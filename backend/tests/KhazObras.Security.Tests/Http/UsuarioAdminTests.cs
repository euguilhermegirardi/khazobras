using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using KhazObras.Infrastructure.Security;
using KhazObras.Security.Tests.Fakes;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace KhazObras.Security.Tests.Http;

/// <summary>
/// Modulo Usuarios (SPEC secao 6 item 20, somente Master), pipeline HTTP real com repositorios em memoria:
/// politica MasterOnly (401/403) em todas as rotas /users*, 404 de usuario/obra/vinculo inexistente,
/// desativar/reativar (idempotente; 409 em auto-desativacao e no ultimo Master ativo), vinculo idempotente,
/// e-mail repetido = 409, login recusado de usuario inativo e nenhum hash de senha em resposta ou auditoria.
/// </summary>
public sealed class UsuarioAdminTests : IClassFixture<ApiFactory>
{
    private const string SenhaForte = "Senha1234";

    private readonly ApiFactory _factory;

    public UsuarioAdminTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(
        HttpClient Client,
        FakeUserRepository Usuarios,
        FakeUserObraRepository Vinculos,
        FakeLogAuditoriaRepository Logs,
        Guid MasterId,
        Guid ClienteId,
        Guid ObraId);

    /// <summary>Um Master ativo (o ator), um Client ativo e uma obra "Obra A".</summary>
    private async Task<Cenario> CriarCenarioAsync()
    {
        var usuarios = new FakeUserRepository();
        var vinculos = new FakeUserObraRepository();
        var obras = new FakeObraRepository();
        var logs = new FakeLogAuditoriaRepository();

        var masterId = Guid.NewGuid();
        var clienteId = Guid.NewGuid();
        var obraId = Guid.NewGuid();

        await usuarios.CreateAsync(NovoUsuario(masterId, "master@example.com", UserRole.Master, ativo: true));
        await usuarios.CreateAsync(NovoUsuario(clienteId, "cliente@example.com", UserRole.Client, ativo: true));
        await obras.CreateAsync(new Obra { Id = obraId, Nome = "Obra A", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });
        vinculos.NomesDeObra[obraId] = "Obra A";

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IUserRepository>(usuarios);
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, usuarios, vinculos, logs, masterId, clienteId, obraId);
    }

    private static User NovoUsuario(Guid id, string email, UserRole role, bool ativo) => new()
    {
        Id = id,
        Name = $"Usuario {role}",
        Email = email,
        PasswordHash = new PasswordHasherAdapter().Hash(SenhaForte),
        Role = role,
        IsActive = ativo,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

    private static HttpRequestMessage Pedido(HttpMethod metodo, string rota, UserRole? role, Guid? atorId = null, object? corpo = null)
    {
        var request = new HttpRequestMessage(metodo, rota);
        if (role is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value, atorId));
        }

        if (corpo is not null)
        {
            request.Content = JsonContent.Create(corpo);
        }

        return request;
    }

    private static async Task<HttpStatusCode> EnviarAsync(Cenario c, HttpRequestMessage request)
    {
        using var response = await c.Client.SendAsync(request);
        return response.StatusCode;
    }

    // ---------- 401 / 403 em todas as rotas /users* novas ou alteradas ----------

    private static HttpRequestMessage RotaMaster(string nome, Cenario c, UserRole? role) => nome switch
    {
        "GET detalhe" => Pedido(HttpMethod.Get, $"/users/{c.ClienteId}", role),
        "PATCH ativo" => Pedido(HttpMethod.Patch, $"/users/{c.ClienteId}/ativo", role, corpo: new { isActive = false }),
        "POST vincular" => Pedido(HttpMethod.Post, $"/users/{c.ClienteId}/obras/{c.ObraId}", role),
        "DELETE vinculo" => Pedido(HttpMethod.Delete, $"/users/{c.ClienteId}/obras/{c.ObraId}", role),
        _ => throw new ArgumentOutOfRangeException(nameof(nome))
    };

    [Theory]
    [InlineData("GET detalhe")]
    [InlineData("PATCH ativo")]
    [InlineData("POST vincular")]
    [InlineData("DELETE vinculo")]
    public async Task Sem_token_retorna_401(string rota)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, RotaMaster(rota, c, role: null)));
    }

    [Theory]
    [InlineData("GET detalhe", UserRole.Admin)]
    [InlineData("GET detalhe", UserRole.Client)]
    [InlineData("PATCH ativo", UserRole.Admin)]
    [InlineData("PATCH ativo", UserRole.Client)]
    [InlineData("POST vincular", UserRole.Admin)]
    [InlineData("POST vincular", UserRole.Client)]
    [InlineData("DELETE vinculo", UserRole.Admin)]
    [InlineData("DELETE vinculo", UserRole.Client)]
    public async Task Admin_e_cliente_recebem_403_e_nada_muda(string rota, UserRole role)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, RotaMaster(rota, c, role)));

        var cliente = await c.Usuarios.GetByIdAsync(c.ClienteId);
        Assert.True(cliente!.IsActive);
        Assert.Equal(0, c.Vinculos.TotalDeVinculos);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- GET /users/{id} ----------

    [Fact]
    public async Task Detalhe_de_usuario_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Get, $"/users/{Guid.NewGuid()}", UserRole.Master, c.MasterId));

        Assert.Equal(HttpStatusCode.NotFound, status);
    }

    [Fact]
    public async Task Detalhe_devolve_usuario_com_obras_e_sem_hash_de_senha()
    {
        var c = await CriarCenarioAsync();
        await c.Vinculos.LinkAsync(c.ClienteId, c.ObraId);

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"/users/{c.ClienteId}", UserRole.Master, c.MasterId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var corpo = await response.Content.ReadAsStringAsync();
        var cliente = await c.Usuarios.GetByIdAsync(c.ClienteId);
        Assert.DoesNotContain("passwordHash", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(cliente!.PasswordHash, corpo);

        using var json = JsonDocument.Parse(corpo);
        var raiz = json.RootElement;
        Assert.Equal(c.ClienteId, raiz.GetProperty("id").GetGuid());
        Assert.Equal("cliente@example.com", raiz.GetProperty("email").GetString());
        Assert.Equal("Client", raiz.GetProperty("role").GetString());
        Assert.True(raiz.GetProperty("isActive").GetBoolean());

        var obras = raiz.GetProperty("obras");
        Assert.Equal(1, obras.GetArrayLength());
        Assert.Equal(c.ObraId, obras[0].GetProperty("id").GetGuid());
        Assert.Equal("Obra A", obras[0].GetProperty("nome").GetString());
        // So id e nome: nenhum campo financeiro na obra vinculada.
        Assert.Equal(2, obras[0].EnumerateObject().Count());
    }

    // ---------- PATCH /users/{id}/ativo ----------

    [Fact]
    public async Task Ativo_de_usuario_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Patch, $"/users/{Guid.NewGuid()}/ativo", UserRole.Master, c.MasterId, new { isActive = false }));

        Assert.Equal(HttpStatusCode.NotFound, status);
    }

    [Fact]
    public async Task Ativo_com_corpo_sem_isActive_retorna_400_e_nao_desativa()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Patch, $"/users/{c.ClienteId}/ativo", UserRole.Master, c.MasterId, new { }));

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.True((await c.Usuarios.GetByIdAsync(c.ClienteId))!.IsActive);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Master_desativa_e_reativa_usuario_com_auditoria_e_idempotencia()
    {
        var c = await CriarCenarioAsync();
        var rota = $"/users/{c.ClienteId}/ativo";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Patch, rota, UserRole.Master, c.MasterId, new { isActive = false })));
        Assert.False((await c.Usuarios.GetByIdAsync(c.ClienteId))!.IsActive);

        // Repetir nao muda nada e nao duplica a auditoria.
        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Patch, rota, UserRole.Master, c.MasterId, new { isActive = false })));
        var desativacoes = c.Logs.Logs.Where(l => l.Acao == "usuario_desativado").ToList();
        var log = Assert.Single(desativacoes);
        Assert.Equal("user", log.Entidade);
        Assert.Equal(c.ClienteId, log.EntidadeId);
        Assert.Equal(c.MasterId, log.UserId);

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Patch, rota, UserRole.Master, c.MasterId, new { isActive = true })));
        Assert.True((await c.Usuarios.GetByIdAsync(c.ClienteId))!.IsActive);
        Assert.Single(c.Logs.Logs, l => l.Acao == "usuario_reativado");
    }

    [Fact]
    public async Task Master_nao_pode_desativar_a_si_mesmo_mesmo_havendo_outro_master()
    {
        var c = await CriarCenarioAsync();
        await c.Usuarios.CreateAsync(NovoUsuario(Guid.NewGuid(), "master2@example.com", UserRole.Master, ativo: true));

        var status = await EnviarAsync(c, Pedido(HttpMethod.Patch, $"/users/{c.MasterId}/ativo", UserRole.Master, c.MasterId, new { isActive = false }));

        Assert.Equal(HttpStatusCode.Conflict, status);
        Assert.True((await c.Usuarios.GetByIdAsync(c.MasterId))!.IsActive);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Nao_desativa_o_ultimo_master_ativo()
    {
        var c = await CriarCenarioAsync();
        // Ator com token de Master que nao e o alvo (ex.: Master ja inativado cujo JWT ainda vale, V1 sem revogacao).
        var atorForaDoBanco = Guid.NewGuid();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Patch, $"/users/{c.MasterId}/ativo", UserRole.Master, atorForaDoBanco, new { isActive = false }));

        Assert.Equal(HttpStatusCode.Conflict, status);
        Assert.True((await c.Usuarios.GetByIdAsync(c.MasterId))!.IsActive);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Desativa_outro_master_quando_resta_ao_menos_um_ativo()
    {
        var c = await CriarCenarioAsync();
        var outroMasterId = Guid.NewGuid();
        await c.Usuarios.CreateAsync(NovoUsuario(outroMasterId, "master2@example.com", UserRole.Master, ativo: true));

        var status = await EnviarAsync(c, Pedido(HttpMethod.Patch, $"/users/{outroMasterId}/ativo", UserRole.Master, c.MasterId, new { isActive = false }));

        Assert.Equal(HttpStatusCode.NoContent, status);
        Assert.False((await c.Usuarios.GetByIdAsync(outroMasterId))!.IsActive);
    }

    // ---------- POST/DELETE /users/{userId}/obras/{obraId} ----------

    [Fact]
    public async Task Vincular_com_usuario_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, $"/users/{Guid.NewGuid()}/obras/{c.ObraId}", UserRole.Master, c.MasterId));

        Assert.Equal(HttpStatusCode.NotFound, status);
        Assert.Equal(0, c.Vinculos.TotalDeVinculos);
    }

    [Fact]
    public async Task Vincular_com_obra_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, $"/users/{c.ClienteId}/obras/{Guid.NewGuid()}", UserRole.Master, c.MasterId));

        Assert.Equal(HttpStatusCode.NotFound, status);
        Assert.Equal(0, c.Vinculos.TotalDeVinculos);
    }

    [Fact]
    public async Task Vincular_e_idempotente_e_audita_uma_vez()
    {
        var c = await CriarCenarioAsync();
        var rota = $"/users/{c.ClienteId}/obras/{c.ObraId}";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Post, rota, UserRole.Master, c.MasterId)));
        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Post, rota, UserRole.Master, c.MasterId)));

        Assert.Equal(1, c.Vinculos.TotalDeVinculos);
        Assert.True(await c.Vinculos.HasAccessAsync(c.ClienteId, c.ObraId));
        var log = Assert.Single(c.Logs.Logs, l => l.Acao == "usuario_vinculado_obra");
        Assert.Equal("user", log.Entidade);
        Assert.Equal(c.ClienteId, log.EntidadeId);
    }

    [Fact]
    public async Task Desvincular_vinculo_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Delete, $"/users/{c.ClienteId}/obras/{c.ObraId}", UserRole.Master, c.MasterId));

        Assert.Equal(HttpStatusCode.NotFound, status);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Desvincular_remove_o_vinculo_audita_e_repetir_retorna_404()
    {
        var c = await CriarCenarioAsync();
        await c.Vinculos.LinkAsync(c.ClienteId, c.ObraId);
        var rota = $"/users/{c.ClienteId}/obras/{c.ObraId}";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Master, c.MasterId)));

        Assert.False(await c.Vinculos.HasAccessAsync(c.ClienteId, c.ObraId));
        Assert.Single(c.Logs.Logs, l => l.Acao == "usuario_desvinculado_obra");
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Master, c.MasterId)));
    }

    // ---------- POST /users ----------

    [Fact]
    public async Task Criar_usuario_com_email_repetido_retorna_409()
    {
        var c = await CriarCenarioAsync();
        var corpo = new { name = "Outro", email = "cliente@example.com", password = SenhaForte, role = "Client" };

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, "/users", UserRole.Master, c.MasterId, corpo));

        Assert.Equal(HttpStatusCode.Conflict, status);
    }

    [Fact]
    public async Task Criar_usuario_com_senha_fraca_retorna_400()
    {
        var c = await CriarCenarioAsync();
        var corpo = new { name = "Novo", email = "novo@example.com", password = "fraca", role = "Client" };

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, "/users", UserRole.Master, c.MasterId, corpo));

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Null(await c.Usuarios.GetByEmailAsync("novo@example.com"));
    }

    [Theory]
    [InlineData(257, HttpStatusCode.BadRequest)]
    [InlineData(1000, HttpStatusCode.BadRequest)]
    [InlineData(256, HttpStatusCode.Created)]
    public async Task Criar_usuario_respeita_o_teto_de_256_caracteres_da_senha_antes_do_hasher(int tamanho, HttpStatusCode esperado)
    {
        var c = await CriarCenarioAsync();
        var senha = "Aa1" + new string('x', tamanho - 3);
        var corpo = new { name = "Novo", email = "novo@example.com", password = senha, role = "Client" };

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, "/users", UserRole.Master, c.MasterId, corpo));

        Assert.Equal(esperado, status);
        Assert.Equal(esperado == HttpStatusCode.Created, await c.Usuarios.GetByEmailAsync("novo@example.com") is not null);
    }

    [Fact]
    public async Task Criar_usuario_retorna_201_sem_hash_e_audita_sem_senha()
    {
        var c = await CriarCenarioAsync();
        var corpo = new { name = "Novo", email = "novo@example.com", password = SenhaForte, role = "Client" };

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, "/users", UserRole.Master, c.MasterId, corpo));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var texto = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("passwordHash", texto, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(SenhaForte, texto);

        var criado = await c.Usuarios.GetByEmailAsync("novo@example.com");
        Assert.NotNull(criado);
        Assert.DoesNotContain(criado!.PasswordHash, texto);

        var log = Assert.Single(c.Logs.Logs, l => l.Acao == "usuario_criado");
        Assert.Equal("user", log.Entidade);
        Assert.Equal(criado.Id, log.EntidadeId);
        Assert.DoesNotContain(SenhaForte, log.Detalhes ?? string.Empty);
        Assert.DoesNotContain(criado.PasswordHash, log.Detalhes ?? string.Empty);
    }

    // ---------- GET /users (varredura do modulo) ----------

    [Fact]
    public async Task Lista_de_usuarios_nao_expoe_hash_de_senha()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/users", UserRole.Master, c.MasterId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var texto = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("passwordHash", texto, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain((await c.Usuarios.GetByIdAsync(c.ClienteId))!.PasswordHash, texto);
    }

    // ---------- Login de usuario inativo ----------

    [Fact]
    public async Task Login_de_usuario_inativo_retorna_401_sem_revelar_o_motivo()
    {
        var c = await CriarCenarioAsync();
        await c.Usuarios.CreateAsync(NovoUsuario(Guid.NewGuid(), "inativo@example.com", UserRole.Client, ativo: false));

        using var inativo = await c.Client.PostAsJsonAsync("/auth/login", new { email = "inativo@example.com", password = SenhaForte });
        using var senhaErrada = await c.Client.PostAsJsonAsync("/auth/login", new { email = "cliente@example.com", password = "Errada1234" });

        Assert.Equal(HttpStatusCode.Unauthorized, inativo.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, senhaErrada.StatusCode);
        // Mesma resposta de uma senha errada: nada que diga "usuario inativo".
        Assert.Equal(await senhaErrada.Content.ReadAsStringAsync(), await inativo.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Login_volta_a_funcionar_depois_de_reativar()
    {
        var c = await CriarCenarioAsync();
        var rota = $"/users/{c.ClienteId}/ativo";
        var credenciais = new { email = "cliente@example.com", password = SenhaForte };

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Patch, rota, UserRole.Master, c.MasterId, new { isActive = false })));
        using (var recusado = await c.Client.PostAsJsonAsync("/auth/login", credenciais))
        {
            Assert.Equal(HttpStatusCode.Unauthorized, recusado.StatusCode);
        }

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Patch, rota, UserRole.Master, c.MasterId, new { isActive = true })));
        using var aceito = await c.Client.PostAsJsonAsync("/auth/login", credenciais);

        Assert.Equal(HttpStatusCode.OK, aceito.StatusCode);
    }
}
