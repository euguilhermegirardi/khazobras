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
/// POST /users/me/senha: qualquer usuario autenticado troca SOMENTE a propria senha (o id vem do token, nunca do corpo).
/// Pipeline HTTP real com repositorios em memoria: 401, 204 (login novo funciona, antigo recusado), 400 de senha atual
/// errada / nova fraca / nova igual a atual, ninguem troca a senha de outro, conta inativa = 403, e nem resposta nem
/// auditoria carregam senha ou hash.
/// </summary>
public sealed class SenhaPropriaTests : IClassFixture<ApiFactory>
{
    private const string SenhaAtual = "Senha1234";
    private const string SenhaNova = "NovaSenha567";
    private const string SenhaDoOutro = "OutroUser999";

    private readonly ApiFactory _factory;

    public SenhaPropriaTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(
        HttpClient Client,
        FakeUserRepository Usuarios,
        FakeLogAuditoriaRepository Logs,
        Guid ClienteId,
        Guid AdminId,
        string HashClienteOriginal,
        string HashAdminOriginal);

    private async Task<Cenario> CriarCenarioAsync()
    {
        var usuarios = new FakeUserRepository();
        var logs = new FakeLogAuditoriaRepository();
        var clienteId = Guid.NewGuid();
        var adminId = Guid.NewGuid();

        var cliente = NovoUsuario(clienteId, "cliente@example.com", UserRole.Client, SenhaAtual, ativo: true);
        var admin = NovoUsuario(adminId, "admin@example.com", UserRole.Admin, SenhaDoOutro, ativo: true);
        await usuarios.CreateAsync(cliente);
        await usuarios.CreateAsync(admin);

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IUserRepository>(usuarios);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, usuarios, logs, clienteId, adminId, cliente.PasswordHash, admin.PasswordHash);
    }

    private static User NovoUsuario(Guid id, string email, UserRole role, string senha, bool ativo) => new()
    {
        Id = id,
        Name = $"Usuario {role}",
        Email = email,
        PasswordHash = new PasswordHasherAdapter().Hash(senha),
        Role = role,
        IsActive = ativo,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

    private static HttpRequestMessage Trocar(UserRole? role, Guid? userId, object corpo)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/users/me/senha") { Content = JsonContent.Create(corpo) };
        if (role is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value, userId));
        }

        return request;
    }

    private static async Task<HttpStatusCode> LoginAsync(Cenario c, string email, string senha)
    {
        using var response = await c.Client.PostAsJsonAsync("/auth/login", new { email, password = senha });
        return response.StatusCode;
    }

    private static void AssertSemSegredos(Cenario c, string textoDaResposta, params string[] senhas)
    {
        var segredos = senhas
            .Concat([c.HashClienteOriginal, c.HashAdminOriginal])
            .Concat(c.Usuarios.GetAllAsync().Result.Select(u => u.PasswordHash))
            .ToList();

        foreach (var segredo in segredos)
        {
            Assert.DoesNotContain(segredo, textoDaResposta);
            foreach (var log in c.Logs.Logs)
            {
                Assert.DoesNotContain(segredo, log.Detalhes ?? string.Empty);
                Assert.DoesNotContain(segredo, log.Acao);
                Assert.DoesNotContain(segredo, log.Entidade);
            }
        }

        Assert.DoesNotContain("passwordHash", textoDaResposta, StringComparison.OrdinalIgnoreCase);
    }

    // ---------- 401 ----------

    [Fact]
    public async Task Sem_token_retorna_401_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Trocar(role: null, userId: null, new { senhaAtual = SenhaAtual, novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(c.HashClienteOriginal, (await c.Usuarios.GetByIdAsync(c.ClienteId))!.PasswordHash);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Token_de_usuario_inexistente_retorna_401()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, Guid.NewGuid(), new { senhaAtual = SenhaAtual, novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- 204: feliz ----------

    [Theory]
    [InlineData(UserRole.Client)]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Qualquer_perfil_troca_a_propria_senha_e_o_login_novo_funciona(UserRole role)
    {
        var c = await CriarCenarioAsync();
        var id = Guid.NewGuid();
        var email = $"{role.ToString().ToLowerInvariant()}-proprio@example.com";
        await c.Usuarios.CreateAsync(NovoUsuario(id, email, role, SenhaAtual, ativo: true));

        using var response = await c.Client.SendAsync(Trocar(role, id, new { senhaAtual = SenhaAtual, novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var corpo = await response.Content.ReadAsStringAsync();
        Assert.Equal(string.Empty, corpo);

        Assert.Equal(HttpStatusCode.OK, await LoginAsync(c, email, SenhaNova));
        Assert.Equal(HttpStatusCode.Unauthorized, await LoginAsync(c, email, SenhaAtual));

        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("senha_alterada", log.Acao);
        Assert.Equal("user", log.Entidade);
        Assert.Equal(id, log.EntidadeId);
        Assert.Equal(id, log.UserId);
        Assert.Null(log.Detalhes);
        AssertSemSegredos(c, corpo, SenhaAtual, SenhaNova);
    }

    [Fact]
    public async Task Troca_nao_afeta_a_senha_de_outros_usuarios()
    {
        var c = await CriarCenarioAsync();

        await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = SenhaAtual, novaSenha = SenhaNova }));

        Assert.Equal(c.HashAdminOriginal, (await c.Usuarios.GetByIdAsync(c.AdminId))!.PasswordHash);
        Assert.Equal(HttpStatusCode.OK, await LoginAsync(c, "admin@example.com", SenhaDoOutro));
    }

    // ---------- 400 ----------

    [Fact]
    public async Task Senha_atual_errada_retorna_400_com_mensagem_fixa_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = "Errada1234", novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var texto = await response.Content.ReadAsStringAsync();
        using var json = JsonDocument.Parse(texto);
        Assert.Equal("Senha atual incorreta.", json.RootElement.GetProperty("message").GetString());
        Assert.Equal(1, json.RootElement.EnumerateObject().Count());
        Assert.DoesNotContain("Errada1234", texto);
        Assert.DoesNotContain(SenhaNova, texto);

        Assert.Equal(c.HashClienteOriginal, (await c.Usuarios.GetByIdAsync(c.ClienteId))!.PasswordHash);
        // A tentativa falha e auditada (so a acao e o proprio usuario; nenhum detalhe).
        AssertTentativaFalhaAuditada(c, c.ClienteId);
        Assert.Equal(HttpStatusCode.OK, await LoginAsync(c, "cliente@example.com", SenhaAtual));
        AssertSemSegredos(c, texto, "Errada1234", SenhaNova);
    }

    private static void AssertTentativaFalhaAuditada(Cenario c, Guid userId)
    {
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("senha_alteracao_falhou", log.Acao);
        Assert.Equal("user", log.Entidade);
        Assert.Equal(userId, log.EntidadeId);
        Assert.Equal(userId, log.UserId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Senha_atual_errada_audita_senha_alteracao_falhou_sem_nenhum_campo_com_senha()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = "Errada1234", novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        AssertTentativaFalhaAuditada(c, c.ClienteId);
        var log = c.Logs.Logs[0];
        foreach (var campo in new[] { log.Acao, log.Entidade, log.Detalhes ?? string.Empty, log.EntidadeId?.ToString() ?? string.Empty })
        {
            Assert.DoesNotContain("Errada1234", campo);
            Assert.DoesNotContain(SenhaNova, campo);
            Assert.DoesNotContain(SenhaAtual, campo);
            Assert.DoesNotContain(c.HashClienteOriginal, campo);
        }
    }

    [Fact]
    public async Task Tentativas_falhas_repetidas_geram_um_log_cada_e_a_senha_correta_depois_funciona()
    {
        var c = await CriarCenarioAsync();

        for (var i = 0; i < 3; i++)
        {
            using var falha = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = "Errada1234", novaSenha = SenhaNova }));
            Assert.Equal(HttpStatusCode.BadRequest, falha.StatusCode);
        }

        using var ok = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = SenhaAtual, novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.NoContent, ok.StatusCode);
        Assert.Equal(3, c.Logs.Logs.Count(l => l.Acao == "senha_alteracao_falhou"));
        Assert.Equal(1, c.Logs.Logs.Count(l => l.Acao == "senha_alterada"));
    }

    [Fact]
    public async Task Senha_atual_nao_auditada_quando_a_validacao_falha_antes_da_conferencia()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = "Errada1234", novaSenha = "fraca" }));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(c.Logs.Logs);
    }

    public static TheoryData<string, string> NovasSenhasFracas => new()
    {
        { "curta", "Ab1" },
        { "sem maiuscula", "senha12345" },
        { "sem minuscula", "SENHA12345" },
        { "sem numero", "SenhaSemNumero" },
        { "vazia", "" },
    };

    [Theory]
    [MemberData(nameof(NovasSenhasFracas))]
    public async Task Nova_senha_fraca_retorna_400_e_nada_muda(string caso, string nova)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = SenhaAtual, novaSenha = nova }));

        Assert.True(response.StatusCode == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)response.StatusCode}");
        Assert.Equal(c.HashClienteOriginal, (await c.Usuarios.GetByIdAsync(c.ClienteId))!.PasswordHash);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Nova_senha_igual_a_atual_retorna_400_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = SenhaAtual, novaSenha = SenhaAtual }));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("NovaSenha", await response.Content.ReadAsStringAsync());
        Assert.Equal(c.HashClienteOriginal, (await c.Usuarios.GetByIdAsync(c.ClienteId))!.PasswordHash);
        Assert.Empty(c.Logs.Logs);
    }

    [Theory]
    [InlineData("""{ }""")]
    [InlineData("""{ "novaSenha": "NovaSenha567" }""")]
    [InlineData("""{ "senhaAtual": "Senha1234" }""")]
    [InlineData("""{ "senhaAtual": "", "novaSenha": "NovaSenha567" }""")]
    public async Task Campos_ausentes_ou_vazios_retornam_400(string json)
    {
        var c = await CriarCenarioAsync();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/users/me/senha")
        {
            Content = new StringContent(json, System.Text.Encoding.UTF8, "application/json")
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(UserRole.Client, c.ClienteId));

        using var response = await c.Client.SendAsync(request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(c.HashClienteOriginal, (await c.Usuarios.GetByIdAsync(c.ClienteId))!.PasswordHash);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Senha_gigante_retorna_400_sem_rodar_o_hasher()
    {
        var c = await CriarCenarioAsync();
        var gigante = "Aa1" + new string('x', 300);

        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = gigante, novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- Ninguem troca a senha de outro ----------

    [Fact]
    public async Task Corpo_com_userId_de_outro_e_ignorado_e_so_o_dono_do_token_e_alterado()
    {
        var c = await CriarCenarioAsync();

        // Token do cliente, corpo apontando para o admin e usando a senha atual DO CLIENTE.
        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId,
            new { userId = c.AdminId, id = c.AdminId, email = "admin@example.com", senhaAtual = SenhaAtual, novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(c.HashAdminOriginal, (await c.Usuarios.GetByIdAsync(c.AdminId))!.PasswordHash);
        Assert.Equal(HttpStatusCode.OK, await LoginAsync(c, "admin@example.com", SenhaDoOutro));
        Assert.Equal(HttpStatusCode.OK, await LoginAsync(c, "cliente@example.com", SenhaNova));
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal(c.ClienteId, log.EntidadeId);
    }

    [Fact]
    public async Task Corpo_com_userId_de_outro_e_a_senha_atual_do_outro_nao_funciona()
    {
        var c = await CriarCenarioAsync();

        // Token do cliente tentando provar a senha do admin: a conferencia e sempre contra o dono do token.
        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId,
            new { userId = c.AdminId, senhaAtual = SenhaDoOutro, novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(c.HashAdminOriginal, (await c.Usuarios.GetByIdAsync(c.AdminId))!.PasswordHash);
        Assert.Equal(c.HashClienteOriginal, (await c.Usuarios.GetByIdAsync(c.ClienteId))!.PasswordHash);
        // A tentativa falha e registrada em nome do DONO DO TOKEN (nunca do usuario citado no corpo).
        AssertTentativaFalhaAuditada(c, c.ClienteId);
    }

    [Fact]
    public async Task Rota_com_id_de_outro_usuario_nao_existe()
    {
        var c = await CriarCenarioAsync();
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/users/{c.AdminId}/senha")
        {
            Content = JsonContent.Create(new { senhaAtual = SenhaDoOutro, novaSenha = SenhaNova })
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(UserRole.Master, Guid.NewGuid()));

        using var response = await c.Client.SendAsync(request);

        Assert.True(response.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.MethodNotAllowed);
        Assert.Equal(c.HashAdminOriginal, (await c.Usuarios.GetByIdAsync(c.AdminId))!.PasswordHash);
    }

    // ---------- Conta inativa ----------

    [Fact]
    public async Task Usuario_inativo_com_token_ainda_valido_nao_troca_a_senha_403()
    {
        var c = await CriarCenarioAsync();
        var inativoId = Guid.NewGuid();
        var inativo = NovoUsuario(inativoId, "inativo@example.com", UserRole.Client, SenhaAtual, ativo: false);
        await c.Usuarios.CreateAsync(inativo);

        using var response = await c.Client.SendAsync(Trocar(UserRole.Client, inativoId, new { senhaAtual = SenhaAtual, novaSenha = SenhaNova }));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(inativo.PasswordHash, (await c.Usuarios.GetByIdAsync(inativoId))!.PasswordHash);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Token_de_inativo_continua_sendo_aceito_em_get_users_me_lacuna_v1_documentada()
    {
        var c = await CriarCenarioAsync();
        var inativoId = Guid.NewGuid();
        await c.Usuarios.CreateAsync(NovoUsuario(inativoId, "inativo@example.com", UserRole.Client, SenhaAtual, ativo: false));
        using var request = new HttpRequestMessage(HttpMethod.Get, "/users/me");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(UserRole.Client, inativoId));

        using var response = await c.Client.SendAsync(request);

        // Caracteriza a lacuna aceita do V1 (JWT valido por 8h, sem checar is_active): se um dia isto virar 401,
        // atualize este teste e o API.md. Login, porem, segue recusado.
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, await LoginAsync(c, "inativo@example.com", SenhaAtual));
    }

    // ---------- Token antigo nao e revogado ----------

    [Fact]
    public async Task Token_emitido_antes_da_troca_continua_valido_lacuna_v1_documentada()
    {
        var c = await CriarCenarioAsync();
        var tokenAntigo = TestTokens.For(UserRole.Client, c.ClienteId);

        using var troca = await c.Client.SendAsync(Trocar(UserRole.Client, c.ClienteId, new { senhaAtual = SenhaAtual, novaSenha = SenhaNova }));
        Assert.Equal(HttpStatusCode.NoContent, troca.StatusCode);

        using var request = new HttpRequestMessage(HttpMethod.Get, "/users/me");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokenAntigo);
        using var response = await c.Client.SendAsync(request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
