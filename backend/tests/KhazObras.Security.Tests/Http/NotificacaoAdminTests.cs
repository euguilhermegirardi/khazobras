using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using KhazObras.Security.Tests.Fakes;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace KhazObras.Security.Tests.Http;

/// <summary>
/// Modulo Notificacoes (SPEC secao 6 item 14 e secao 7), pipeline HTTP real com repositorios em memoria:
/// POST /notificacoes (obra 404 -> acesso 403 -> corpo 400 -> destinatario cliente ativo da obra 400 -> INSERT),
/// POST /obras/{obraId}/notificacoes (uma notificacao por cliente ativo da obra; 409 sem clientes),
/// GET /obras/{obraId}/notificacoes/destinatarios, isolamento entre obras e POST /notificacoes/{id}/marcar-lida.
///
/// Nao existe teste de "Admin/Master sem acesso a obra": o modelo de acesso (ObraAccessService) libera toda obra
/// existente para Admin e Master; o 403 desses endpoints vem da politica AdminOrMaster (cliente).
/// </summary>
public sealed class NotificacaoAdminTests : IClassFixture<ApiFactory>
{
    private const string SenhaForte = "Senha1234";

    private readonly ApiFactory _factory;

    public NotificacaoAdminTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(
        HttpClient Client,
        FakeNotificacaoRepository Notificacoes,
        FakeUserRepository Usuarios,
        FakeUserObraRepository Vinculos,
        FakeLogAuditoriaRepository Logs,
        Guid AdminId,
        Guid ObraAId,
        Guid ObraBId,
        Guid ClienteAnaId,
        Guid ClienteBrunoId,
        Guid ClienteInativoId,
        Guid ClienteOutraObraId,
        Guid OutroAdminId);

    /// <summary>
    /// Obra A: clientes ativos Ana e Bruno, cliente inativo e um Admin vinculado (nao e cliente).
    /// Obra B: um cliente ativo. Nenhuma notificacao existe no inicio.
    /// </summary>
    private async Task<Cenario> CriarCenarioAsync(bool comClientesNaObraA = true)
    {
        var usuarios = new FakeUserRepository();
        var vinculos = new FakeUserObraRepository();
        var obras = new FakeObraRepository();
        var logs = new FakeLogAuditoriaRepository();
        var notificacoes = new FakeNotificacaoRepository(usuarios, vinculos);

        var adminId = Guid.NewGuid();
        var obraAId = Guid.NewGuid();
        var obraBId = Guid.NewGuid();
        var anaId = Guid.NewGuid();
        var brunoId = Guid.NewGuid();
        var inativoId = Guid.NewGuid();
        var outraObraId = Guid.NewGuid();
        var outroAdminId = Guid.NewGuid();

        await usuarios.CreateAsync(NovoUsuario(adminId, "admin@example.com", "Admin", UserRole.Admin, ativo: true));
        await usuarios.CreateAsync(NovoUsuario(anaId, "ana@example.com", "Ana", UserRole.Client, ativo: true));
        await usuarios.CreateAsync(NovoUsuario(brunoId, "bruno@example.com", "Bruno", UserRole.Client, ativo: true));
        await usuarios.CreateAsync(NovoUsuario(inativoId, "inativo@example.com", "Carlos Inativo", UserRole.Client, ativo: false));
        await usuarios.CreateAsync(NovoUsuario(outraObraId, "outra@example.com", "Diana Outra Obra", UserRole.Client, ativo: true));
        await usuarios.CreateAsync(NovoUsuario(outroAdminId, "admin2@example.com", "Outro Admin", UserRole.Admin, ativo: true));

        await obras.CreateAsync(new Obra { Id = obraAId, Nome = "Obra A", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });
        await obras.CreateAsync(new Obra { Id = obraBId, Nome = "Obra B", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });

        if (comClientesNaObraA)
        {
            await vinculos.LinkAsync(anaId, obraAId);
            await vinculos.LinkAsync(brunoId, obraAId);
        }

        await vinculos.LinkAsync(inativoId, obraAId);
        await vinculos.LinkAsync(outroAdminId, obraAId);
        await vinculos.LinkAsync(outraObraId, obraBId);

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IUserRepository>(usuarios);
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<INotificacaoRepository>(notificacoes);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, notificacoes, usuarios, vinculos, logs, adminId, obraAId, obraBId,
            anaId, brunoId, inativoId, outraObraId, outroAdminId);
    }

    private static User NovoUsuario(Guid id, string email, string nome, UserRole role, bool ativo) => new()
    {
        Id = id,
        Name = nome,
        Email = email,
        PasswordHash = string.Empty,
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

    private static HttpRequestMessage Criar(Cenario c, UserRole? role, Guid obraId, Guid userId, object modulos, string canal = "app") =>
        Pedido(HttpMethod.Post, "/notificacoes", role, c.AdminId, new { obraId, userId, modulos, canal });

    private static HttpRequestMessage NotificarObra(Cenario c, UserRole? role, Guid obraId, object? corpo) =>
        Pedido(HttpMethod.Post, $"/obras/{obraId}/notificacoes", role, c.AdminId, corpo ?? new { });

    private static HttpRequestMessage Destinatarios(Cenario c, UserRole? role, Guid obraId) =>
        Pedido(HttpMethod.Get, $"/obras/{obraId}/notificacoes/destinatarios", role, c.AdminId);

    // ---------- POST /notificacoes ----------

    [Fact]
    public async Task Criar_sem_token_retorna_401()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Criar(c, null, c.ObraAId, c.ClienteAnaId, new[] { "financeiro" })));
        Assert.Empty(c.Notificacoes.Notificacoes);
    }

    [Fact]
    public async Task Criar_como_cliente_retorna_403_e_nada_e_criado()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, "/notificacoes", UserRole.Client, c.ClienteAnaId,
            new { obraId = c.ObraAId, userId = c.ClienteAnaId, modulos = new[] { "financeiro" }, canal = "app" }));

        Assert.Equal(HttpStatusCode.Forbidden, status);
        Assert.Empty(c.Notificacoes.Notificacoes);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Criar_com_obra_inexistente_retorna_404_e_nada_e_criado()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Criar(c, UserRole.Admin, Guid.NewGuid(), c.ClienteAnaId, new[] { "financeiro" }));

        Assert.Equal(HttpStatusCode.NotFound, status);
        Assert.Empty(c.Notificacoes.Notificacoes);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Criar_com_obra_inexistente_retorna_404_mesmo_com_corpo_invalido()
    {
        var c = await CriarCenarioAsync();

        // Ordem: a obra e resolvida antes de validar o corpo.
        var status = await EnviarAsync(c, Criar(c, UserRole.Admin, Guid.NewGuid(), c.ClienteAnaId, Array.Empty<string>()));

        Assert.Equal(HttpStatusCode.NotFound, status);
    }

    [Theory]
    [InlineData("vazia")]
    [InlineData("desconhecido")]
    [InlineData("repetido")]
    [InlineData("sinonimo repetido")]
    [InlineData("vazio no meio")]
    public async Task Criar_com_modulos_invalidos_retorna_400_e_nada_e_criado(string caso)
    {
        var c = await CriarCenarioAsync();
        string[] modulos = caso switch
        {
            "vazia" => Array.Empty<string>(),
            "desconhecido" => new[] { "financeiro", "relatorio_extra" },
            "repetido" => new[] { "financeiro", "Financeiro" },
            "sinonimo repetido" => new[] { "medicoes", "fechamento" },
            _ => new[] { "financeiro", " " }
        };

        var status = await EnviarAsync(c, Criar(c, UserRole.Admin, c.ObraAId, c.ClienteAnaId, modulos));

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Empty(c.Notificacoes.Notificacoes);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Criar_sem_a_lista_de_modulos_retorna_400()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, "/notificacoes", UserRole.Admin, c.AdminId,
            new { obraId = c.ObraAId, userId = c.ClienteAnaId, canal = "app" }));

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Empty(c.Notificacoes.Notificacoes);
    }

    [Fact]
    public async Task Criar_com_canal_vazio_ou_longo_demais_retorna_400()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Criar(c, UserRole.Admin, c.ObraAId, c.ClienteAnaId, new[] { "financeiro" }, canal: "")));
        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Criar(c, UserRole.Admin, c.ObraAId, c.ClienteAnaId, new[] { "financeiro" }, canal: new string('x', 31))));
        Assert.Empty(c.Notificacoes.Notificacoes);
    }

    [Theory]
    [InlineData("inexistente")]
    [InlineData("inativo")]
    [InlineData("admin da obra")]
    [InlineData("cliente de outra obra")]
    public async Task Criar_para_destinatario_que_nao_e_cliente_ativo_da_obra_retorna_400_sem_revelar_o_motivo(string caso)
    {
        var c = await CriarCenarioAsync();
        var destinatario = caso switch
        {
            "inexistente" => Guid.NewGuid(),
            "inativo" => c.ClienteInativoId,
            "admin da obra" => c.OutroAdminId,
            _ => c.ClienteOutraObraId
        };

        using var response = await c.Client.SendAsync(Criar(c, UserRole.Admin, c.ObraAId, destinatario, new[] { "financeiro" }));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(c.Notificacoes.Notificacoes);
        Assert.Empty(c.Logs.Logs);

        // Mesma mensagem para todos os casos: nao diz se o usuario existe, esta inativo ou e de outra obra.
        var corpo = await response.Content.ReadAsStringAsync();
        Assert.Contains("cliente ativo desta obra", corpo);
        Assert.DoesNotContain("inativ", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("example.com", corpo);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Criar_caminho_feliz_retorna_201_normaliza_modulos_e_audita(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Criar(c, role, c.ObraAId, c.ClienteAnaId, new[] { "Financeiro", "medicoes" }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var raiz = json.RootElement;
        Assert.Equal(c.ClienteAnaId, raiz.GetProperty("userId").GetGuid());
        Assert.Equal(c.ObraAId, raiz.GetProperty("obraId").GetGuid());
        Assert.Equal("app", raiz.GetProperty("canal").GetString());
        Assert.Equal(new[] { "financeiro", "fechamento" }, raiz.GetProperty("modulos").EnumerateArray().Select(m => m.GetString()!).ToArray());
        Assert.Equal(JsonValueKind.Null, raiz.GetProperty("lidaAt").ValueKind);

        var gravada = Assert.Single(c.Notificacoes.Notificacoes);
        Assert.Equal(c.ClienteAnaId, gravada.UserId);

        var log = Assert.Single(c.Logs.Logs, l => l.Acao == "notificacao_enviada");
        Assert.Equal("obra", log.Entidade);
        Assert.Equal(c.ObraAId, log.EntidadeId);
        Assert.DoesNotContain("example.com", log.Detalhes ?? string.Empty);
    }

    // ---------- POST /obras/{obraId}/notificacoes ----------

    [Fact]
    public async Task Notificar_obra_sem_token_retorna_401()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, NotificarObra(c, null, c.ObraAId, new { modulos = new[] { "financeiro" } })));
        Assert.Empty(c.Notificacoes.Notificacoes);
    }

    [Fact]
    public async Task Notificar_obra_como_cliente_retorna_403_e_nada_e_criado()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, $"/obras/{c.ObraAId}/notificacoes", UserRole.Client, c.ClienteAnaId, new { modulos = new[] { "financeiro" } }));

        Assert.Equal(HttpStatusCode.Forbidden, status);
        Assert.Empty(c.Notificacoes.Notificacoes);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Notificar_obra_inexistente_retorna_404_e_nada_e_criado()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, NotificarObra(c, UserRole.Admin, Guid.NewGuid(), new { modulos = new[] { "financeiro" } }));

        Assert.Equal(HttpStatusCode.NotFound, status);
        Assert.Empty(c.Notificacoes.Notificacoes);
        Assert.Empty(c.Logs.Logs);
    }

    [Theory]
    [InlineData("vazia")]
    [InlineData("desconhecido")]
    [InlineData("repetido")]
    [InlineData("ausente")]
    public async Task Notificar_obra_com_modulos_invalidos_retorna_400_e_nada_e_criado(string caso)
    {
        var c = await CriarCenarioAsync();
        object corpo = caso switch
        {
            "vazia" => new { modulos = Array.Empty<string>() },
            "desconhecido" => new { modulos = new[] { "estoque" } },
            "repetido" => new { modulos = new[] { "projetos", "projetos" } },
            _ => new { }
        };

        var status = await EnviarAsync(c, NotificarObra(c, UserRole.Admin, c.ObraAId, corpo));

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Empty(c.Notificacoes.Notificacoes);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Notificar_obra_sem_cliente_ativo_retorna_409_e_nada_e_criado()
    {
        // Obra A so tem um cliente inativo e um Admin vinculados.
        var c = await CriarCenarioAsync(comClientesNaObraA: false);

        using var response = await c.Client.SendAsync(NotificarObra(c, UserRole.Admin, c.ObraAId, new { modulos = new[] { "financeiro" } }));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.False(string.IsNullOrWhiteSpace(json.RootElement.GetProperty("message").GetString()));
        Assert.Empty(c.Notificacoes.Notificacoes);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Notificar_obra_cria_uma_notificacao_por_cliente_ativo_da_obra_numa_unica_gravacao()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(NotificarObra(c, UserRole.Admin, c.ObraAId, new { modulos = new[] { "financeiro", "Cronograma" } }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(2, json.RootElement.GetProperty("enviadas").GetInt32());

        // So Ana e Bruno: nem o cliente inativo, nem o Admin vinculado, nem o cliente da obra B.
        Assert.Equal(2, c.Notificacoes.Notificacoes.Count);
        Assert.Equal(
            new[] { c.ClienteAnaId, c.ClienteBrunoId }.OrderBy(i => i),
            c.Notificacoes.Notificacoes.Select(n => n.UserId).OrderBy(i => i));
        Assert.All(c.Notificacoes.Notificacoes, n =>
        {
            Assert.Equal(c.ObraAId, n.ObraId);
            Assert.Equal("app", n.Canal);
            Assert.Equal(new[] { "financeiro", "cronograma" }, n.Modulos.ToArray());
            Assert.Null(n.LidaAt);
        });
        Assert.Equal(1, c.Notificacoes.ChamadasCreateMany);

        var log = Assert.Single(c.Logs.Logs, l => l.Acao == "notificacao_enviada");
        Assert.Equal("obra", log.Entidade);
        Assert.Equal(c.ObraAId, log.EntidadeId);
        Assert.Equal(c.AdminId, log.UserId);
        using var detalhes = JsonDocument.Parse(log.Detalhes!);
        Assert.Equal(2, detalhes.RootElement.GetProperty("destinatarios").GetInt32());
        Assert.Equal(2, detalhes.RootElement.GetProperty("modulos").GetArrayLength());
        Assert.DoesNotContain("example.com", log.Detalhes!);
    }

    [Fact]
    public async Task Cliente_de_uma_obra_nao_recebe_notificacao_criada_para_outra_obra()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, NotificarObra(c, UserRole.Admin, c.ObraBId, new { modulos = new[] { "contratos" } })));

        // Diana (obra B) recebeu; Ana e Bruno (obra A) nao veem nada em /notificacoes/minhas.
        Assert.Equal(0, await ContarMinhasAsync(c, c.ClienteAnaId));
        Assert.Equal(0, await ContarMinhasAsync(c, c.ClienteBrunoId));
        Assert.Equal(1, await ContarMinhasAsync(c, c.ClienteOutraObraId));
    }

    [Fact]
    public async Task Notificacao_individual_para_cliente_da_obra_A_nao_aparece_para_cliente_da_obra_B()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Criar(c, UserRole.Admin, c.ObraAId, c.ClienteAnaId, new[] { "financeiro" })));

        Assert.Equal(1, await ContarMinhasAsync(c, c.ClienteAnaId));
        Assert.Equal(0, await ContarMinhasAsync(c, c.ClienteOutraObraId));
    }

    private static async Task<int> ContarMinhasAsync(Cenario c, Guid userId)
    {
        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/notificacoes/minhas", UserRole.Client, userId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.GetArrayLength();
    }

    // ---------- GET /obras/{obraId}/notificacoes/destinatarios ----------

    [Fact]
    public async Task Destinatarios_sem_token_retorna_401()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Destinatarios(c, null, c.ObraAId)));
    }

    [Fact]
    public async Task Destinatarios_como_cliente_retorna_403()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Get, $"/obras/{c.ObraAId}/notificacoes/destinatarios", UserRole.Client, c.ClienteAnaId));

        Assert.Equal(HttpStatusCode.Forbidden, status);
    }

    [Fact]
    public async Task Destinatarios_de_obra_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Destinatarios(c, UserRole.Admin, Guid.NewGuid())));
    }

    [Fact]
    public async Task Destinatarios_lista_so_clientes_ativos_da_obra_por_nome_e_so_com_id_e_nome()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Destinatarios(c, UserRole.Master, c.ObraAId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var texto = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("example.com", texto);
        Assert.DoesNotContain("hash", texto, StringComparison.OrdinalIgnoreCase);

        using var json = JsonDocument.Parse(texto);
        var itens = json.RootElement.EnumerateArray().ToList();
        Assert.Equal(new[] { "Ana", "Bruno" }, itens.Select(i => i.GetProperty("nome").GetString()!).ToArray());
        Assert.Equal(new[] { c.ClienteAnaId, c.ClienteBrunoId }, itens.Select(i => i.GetProperty("id").GetGuid()).ToArray());
        Assert.All(itens, i => Assert.Equal(2, i.EnumerateObject().Count()));
    }

    [Fact]
    public async Task Destinatarios_de_obra_sem_clientes_ativos_devolve_lista_vazia()
    {
        var c = await CriarCenarioAsync(comClientesNaObraA: false);

        using var response = await c.Client.SendAsync(Destinatarios(c, UserRole.Admin, c.ObraAId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(0, json.RootElement.GetArrayLength());
    }

    // ---------- GET /notificacoes/minhas e POST /notificacoes/{id}/marcar-lida (varredura do modulo) ----------

    private static async Task<Notificacao> SemearAsync(Cenario c, Guid userId, Guid obraId)
    {
        var notificacao = new Notificacao
        {
            Id = Guid.NewGuid(),
            ObraId = obraId,
            UserId = userId,
            Modulos = ["financeiro"],
            Canal = "app",
            EnviadoAt = DateTime.UtcNow
        };

        return await c.Notificacoes.CreateAsync(notificacao);
    }

    [Fact]
    public async Task Marcar_lida_sem_token_retorna_401()
    {
        var c = await CriarCenarioAsync();
        var n = await SemearAsync(c, c.ClienteAnaId, c.ObraAId);

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, $"/notificacoes/{n.Id}/marcar-lida", role: null));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        Assert.Null(n.LidaAt);
    }

    [Fact]
    public async Task Marcar_lida_de_notificacao_de_outro_usuario_retorna_403_e_nao_altera()
    {
        var c = await CriarCenarioAsync();
        var n = await SemearAsync(c, c.ClienteAnaId, c.ObraAId);

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, $"/notificacoes/{n.Id}/marcar-lida", UserRole.Client, c.ClienteBrunoId));

        Assert.Equal(HttpStatusCode.Forbidden, status);
        Assert.Null(n.LidaAt);
    }

    [Fact]
    public async Task Marcar_lida_de_notificacao_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, $"/notificacoes/{Guid.NewGuid()}/marcar-lida", UserRole.Client, c.ClienteAnaId));

        Assert.Equal(HttpStatusCode.NotFound, status);
    }

    [Fact]
    public async Task Marcar_lida_da_propria_notificacao_retorna_204_e_preenche_lidaAt()
    {
        var c = await CriarCenarioAsync();
        var n = await SemearAsync(c, c.ClienteAnaId, c.ObraAId);

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, $"/notificacoes/{n.Id}/marcar-lida", UserRole.Client, c.ClienteAnaId));

        Assert.Equal(HttpStatusCode.NoContent, status);
        Assert.NotNull(n.LidaAt);

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/notificacoes/minhas", UserRole.Client, c.ClienteAnaId));
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var item = Assert.Single(json.RootElement.EnumerateArray());
        Assert.Equal(n.Id, item.GetProperty("id").GetGuid());
        Assert.NotEqual(JsonValueKind.Null, item.GetProperty("lidaAt").ValueKind);
    }

    [Fact]
    public async Task Minhas_so_devolve_notificacoes_do_proprio_usuario()
    {
        var c = await CriarCenarioAsync();
        var daAna = await SemearAsync(c, c.ClienteAnaId, c.ObraAId);
        await SemearAsync(c, c.ClienteBrunoId, c.ObraAId);

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/notificacoes/minhas", UserRole.Client, c.ClienteAnaId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var item = Assert.Single(json.RootElement.EnumerateArray());
        Assert.Equal(daAna.Id, item.GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task Minhas_sem_token_retorna_401()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Pedido(HttpMethod.Get, "/notificacoes/minhas", role: null)));
    }
}
