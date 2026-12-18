using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Services;
using KhazObras.Application.Validators;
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
/// Modulo Proximas acoes (SPEC secao 6 item 3), POR OBRA: pipeline HTTP real com repositorios em memoria e relogio fixo.
/// Ordem em todas as rotas: obra (404) -> acesso (403) -> parametros da query (400) / acao DESTA obra (404) -> corpo (400) -> escrita.
/// Politica AdminOrMaster (401 sem token, 403 Client sem vazar nada), IDOR entre obras (404 e nada muda), CRUD completo,
/// 400 por validacao (e JSON/tipo malformado, nunca 500), busca literal, filtro de status, ordenacao, calculo de "atrasada"
/// (fuso Sao Paulo), auditoria so com ids e ator inexistente = 401 sem gravar.
///
/// Nao existe teste de "Admin sem acesso a obra": o modelo de acesso (ObraAccessService) libera toda obra existente
/// para Admin e Master; o 403 vem da politica AdminOrMaster (Client). Se esse modelo mudar, estes testes devem ganhar o caso.
/// O SQL real (ILIKE com ESCAPE, NULLS LAST, LIMIT) mora no repositorio e nao e exercitado aqui (sem banco).
/// </summary>
public sealed class ProximasAcoesTests : IClassFixture<ApiFactory>
{
    // 2026-10-20 15:00 UTC = 12:00 em Sao Paulo: "hoje" e 2026-10-20.
    private static readonly DateTimeOffset AgoraPadrao = new(2026, 10, 20, 15, 0, 0, TimeSpan.Zero);

    private readonly ApiFactory _factory;

    public ProximasAcoesTests(ApiFactory factory) => _factory = factory;

    private sealed class RelogioFixo : TimeProvider
    {
        private readonly DateTimeOffset _agora;

        public RelogioFixo(DateTimeOffset agora) => _agora = agora;

        public override DateTimeOffset GetUtcNow() => _agora;
    }

    private sealed record Cenario(
        HttpClient Client,
        FakeProximaAcaoRepository Acoes,
        FakeLogAuditoriaRepository Logs,
        Guid AtorId,
        Guid ClienteId,
        Guid ObraAId,
        Guid ObraBId,
        Guid PedirCimentoId,
        Guid LajeId,
        Guid ArtId,
        Guid ContratoId,
        Guid ProjetoId,
        Guid AcaoBId);

    /// <summary>
    /// Obra A (hoje = 2026-10-20): "Pedir cimento" (Fornecedor Silva, prazo 25/10, pendente), "Concluir laje" (Equipe 1, prazo 10/10,
    /// em andamento = atrasada), "Entregar ART" (sem responsavel e sem prazo), "Fechar contrato eletrica" (Joao, prazo 01/10,
    /// concluida = nao atrasada) e "Aprovar projeto" (Prefeitura, prazo hoje = nao atrasada). Obra B: "Acao da obra B".
    /// Admin sem vinculo a nenhuma obra; Client vinculado a obra A.
    /// </summary>
    private async Task<Cenario> CriarCenarioAsync(DateTimeOffset? agora = null)
    {
        var acoes = new FakeProximaAcaoRepository();
        var logs = new FakeLogAuditoriaRepository();
        var obras = new FakeObraRepository();
        var vinculos = new FakeUserObraRepository();
        var usuarios = new FakeUserRepository();

        var obraAId = Guid.NewGuid();
        var obraBId = Guid.NewGuid();
        await obras.CreateAsync(new Obra { Id = obraAId, Nome = "Obra A", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });
        await obras.CreateAsync(new Obra { Id = obraBId, Nome = "Obra B", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });

        var t0 = new DateTime(2026, 10, 1, 12, 0, 0, DateTimeKind.Utc);
        var cimentoId = Guid.NewGuid();
        var lajeId = Guid.NewGuid();
        var artId = Guid.NewGuid();
        var contratoId = Guid.NewGuid();
        var projetoId = Guid.NewGuid();
        var acaoBId = Guid.NewGuid();
        acoes.Semear(NovaAcao(cimentoId, obraAId, "Pedir cimento", "Fornecedor Silva", new DateOnly(2026, 10, 25), ProximaAcao.Pendente, t0));
        acoes.Semear(NovaAcao(lajeId, obraAId, "Concluir laje", "Equipe 1", new DateOnly(2026, 10, 10), ProximaAcao.EmAndamento, t0.AddMinutes(1)));
        acoes.Semear(NovaAcao(artId, obraAId, "Entregar ART", null, null, ProximaAcao.Pendente, t0.AddMinutes(2)));
        acoes.Semear(NovaAcao(contratoId, obraAId, "Fechar contrato eletrica", "Joao", new DateOnly(2026, 10, 1), ProximaAcao.Concluida, t0.AddMinutes(3)));
        acoes.Semear(NovaAcao(projetoId, obraAId, "Aprovar projeto", "Prefeitura", new DateOnly(2026, 10, 20), ProximaAcao.Pendente, t0.AddMinutes(4)));
        acoes.Semear(NovaAcao(acaoBId, obraBId, "Acao da obra B", "Equipe B", new DateOnly(2026, 10, 5), ProximaAcao.Pendente, t0.AddMinutes(5)));

        var atorId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(atorId, "ator@example.com", UserRole.Admin));
        var clienteId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(clienteId, "cliente@example.com", UserRole.Client));
        await vinculos.LinkAsync(clienteId, obraAId);

        var relogio = new RelogioFixo(agora ?? AgoraPadrao);

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IProximaAcaoRepository>(acoes);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<IUserRepository>(usuarios);
                services.AddSingleton<TimeProvider>(relogio);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, acoes, logs, atorId, clienteId, obraAId, obraBId, cimentoId, lajeId, artId, contratoId, projetoId, acaoBId);
    }

    private static ProximaAcao NovaAcao(Guid id, Guid obraId, string descricao, string? responsavel, DateOnly? prazo, string status, DateTime criadaEm) => new()
    {
        Id = id,
        ObraId = obraId,
        Descricao = descricao,
        Responsavel = responsavel,
        Prazo = prazo,
        Status = status,
        CreatedAt = criadaEm,
        UpdatedAt = criadaEm
    };

    private static User NovoUsuario(Guid id, string email, UserRole role) => new()
    {
        Id = id,
        Name = "Usuario",
        Email = email,
        PasswordHash = "x",
        Role = role,
        IsActive = true,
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

    /// <summary>Corpo como texto JSON cru (para tipos errados e JSON quebrado).</summary>
    private static HttpRequestMessage PedidoJson(HttpMethod metodo, string rota, Cenario c, string json, UserRole role = UserRole.Admin)
    {
        var request = new HttpRequestMessage(metodo, rota)
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json")
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role, c.AtorId));
        return request;
    }

    private static async Task<HttpStatusCode> EnviarAsync(Cenario c, HttpRequestMessage request)
    {
        using var response = await c.Client.SendAsync(request);
        return response.StatusCode;
    }

    private static string Base(Guid obraId) => $"/obras/{obraId}/proximas-acoes";

    private static async Task<List<string?>> DescricoesAsync(Cenario c, Guid obraId, string query = "")
    {
        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(obraId) + query, UserRole.Admin, c.AtorId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.EnumerateArray().Select(e => e.GetProperty("descricao").GetString()).ToList();
    }

    private static void AssertNadaMudou(Cenario c)
    {
        Assert.Equal(0, c.Acoes.Gravacoes);
        Assert.Equal(6, c.Acoes.Acoes.Count);
        var cimento = c.Acoes.Acoes.Single(a => a.Id == c.PedirCimentoId);
        Assert.Equal("Pedir cimento", cimento.Descricao);
        Assert.Equal("Fornecedor Silva", cimento.Responsavel);
        Assert.Equal(new DateOnly(2026, 10, 25), cimento.Prazo);
        Assert.Equal(ProximaAcao.Pendente, cimento.Status);
        Assert.Equal(c.ObraAId, cimento.ObraId);
        var acaoB = c.Acoes.Acoes.Single(a => a.Id == c.AcaoBId);
        Assert.Equal("Acao da obra B", acaoB.Descricao);
        Assert.Equal(c.ObraBId, acaoB.ObraId);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- 401 / 403 em TODAS as rotas ----------

    /// <summary>As cinco rotas contra a obra A (DELETE mira "Entregar ART"; as demais, "Pedir cimento").</summary>
    private static HttpRequestMessage Rota(string nome, Cenario c, UserRole? role) => nome switch
    {
        "GET lista" => Pedido(HttpMethod.Get, Base(c.ObraAId), role, c.AtorId),
        "GET detalhe" => Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.PedirCimentoId}", role, c.AtorId),
        "POST" => Pedido(HttpMethod.Post, Base(c.ObraAId), role, c.AtorId, new { descricao = "Nova acao" }),
        "PUT" => Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.PedirCimentoId}", role, c.AtorId, new { descricao = "Alterada", status = "pendente" }),
        "DELETE" => Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.ArtId}", role, c.AtorId),
        _ => throw new ArgumentOutOfRangeException(nameof(nome))
    };

    [Theory]
    [InlineData("GET lista")]
    [InlineData("GET detalhe")]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public async Task Sem_token_retorna_401_e_nada_muda(string rota)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Rota(rota, c, role: null)));

        AssertNadaMudou(c);
        Assert.Equal(0, c.Acoes.Leituras);
    }

    [Theory]
    [InlineData("GET lista")]
    [InlineData("GET detalhe")]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public async Task Cliente_ate_da_propria_obra_recebe_403_sem_corpo_e_nada_muda(string rota)
    {
        var c = await CriarCenarioAsync();

        // Token de Client (a politica AdminOrMaster decide pelo perfil; o vinculo a obra A nao abre a rota).
        using var response = await c.Client.SendAsync(Rota(rota, c, UserRole.Client));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var corpo = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("cimento", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Silva", corpo, StringComparison.OrdinalIgnoreCase);
        AssertNadaMudou(c);
        Assert.Equal(0, c.Acoes.Leituras);
    }

    [Theory]
    [InlineData("GET lista")]
    [InlineData("GET detalhe")]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public async Task Admin_e_master_passam_em_toda_obra_existente(string rota)
    {
        // ObraAccessService: Admin e Master tem acesso a toda obra (sem vinculo). Controle positivo do 403 acima.
        foreach (var role in new[] { UserRole.Admin, UserRole.Master })
        {
            var c = await CriarCenarioAsync();

            using var response = await c.Client.SendAsync(Rota(rota, c, role));

            Assert.True((int)response.StatusCode is >= 200 and < 300, $"{rota} como {role}: veio {(int)response.StatusCode}");
        }
    }

    // ---------- Obra inexistente: 404 ANTES de tudo (inclusive do corpo e da query) ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Obra_inexistente_retorna_404_em_todas_as_rotas_mesmo_com_corpo_ou_query_invalidos(UserRole role)
    {
        var c = await CriarCenarioAsync();
        var obra = Guid.NewGuid();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(obra), role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(obra) + "?status=xx", role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(obra)}/{c.PedirCimentoId}", role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(obra), role, c.AtorId, new { descricao = "" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(obra)}/{c.PedirCimentoId}", role, c.AtorId, new { descricao = "" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(obra)}/{c.ArtId}", role, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Cliente_em_obra_inexistente_recebe_403_pela_politica_sem_revelar_a_obra()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(Guid.NewGuid()), UserRole.Client, c.ClienteId)));
    }

    // ---------- IDOR: acao de OUTRA obra ----------

    [Fact]
    public async Task Get_de_acao_de_outra_obra_retorna_404_sem_vazar()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.AcaoBId}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.DoesNotContain("obra B", await response.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraBId)}/{c.PedirCimentoId}", UserRole.Master, c.AtorId)));
    }

    [Fact]
    public async Task Put_de_acao_de_outra_obra_retorna_404_mesmo_com_corpo_invalido_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.AcaoBId}", UserRole.Admin, c.AtorId, new { descricao = "Invadida", status = "concluida" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.AcaoBId}", UserRole.Admin, c.AtorId, new { descricao = "" })));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Delete_de_acao_de_outra_obra_retorna_404_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.AcaoBId}", UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraBId)}/{c.ArtId}", UserRole.Master, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Lista_de_uma_obra_nunca_traz_acao_de_outra()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(["Acao da obra B"], await DescricoesAsync(c, c.ObraBId));
        Assert.DoesNotContain("Acao da obra B", await DescricoesAsync(c, c.ObraAId));
        // A busca e o filtro de status tambem respeitam a obra.
        Assert.Empty(await DescricoesAsync(c, c.ObraAId, "?busca=Equipe%20B"));
        Assert.Empty(await DescricoesAsync(c, c.ObraBId, "?busca=cimento"));
    }

    // ---------- Criar ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Post_retorna_201_com_location_aninhado_aparado_status_padrao_e_audita_so_o_id(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), role, c.AtorId,
            new { descricao = "  Contratar pedreiro  ", responsavel = "  Maria  ", prazo = "2026-11-30" }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var raiz = json.RootElement;
        var id = raiz.GetProperty("id").GetGuid();
        Assert.Equal($"{Base(c.ObraAId)}/{id}", response.Headers.Location!.OriginalString);
        Assert.Equal(c.ObraAId, raiz.GetProperty("obraId").GetGuid());
        Assert.Equal("Contratar pedreiro", raiz.GetProperty("descricao").GetString());
        Assert.Equal("Maria", raiz.GetProperty("responsavel").GetString());
        Assert.Equal("2026-11-30", raiz.GetProperty("prazo").GetString());
        Assert.Equal("Pendente", raiz.GetProperty("status").GetString());
        Assert.False(raiz.GetProperty("atrasada").GetBoolean());
        Assert.True(raiz.TryGetProperty("createdAt", out _));
        Assert.True(raiz.TryGetProperty("updatedAt", out _));

        Assert.Equal(7, c.Acoes.Acoes.Count);
        var gravada = c.Acoes.Acoes.Single(a => a.Id == id);
        Assert.Equal(ProximaAcao.Pendente, gravada.Status);
        Assert.Equal("Maria", gravada.Responsavel);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("proxima_acao_criada", log.Acao);
        Assert.Equal("proxima_acao", log.Entidade);
        Assert.Equal(id, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Post_so_com_descricao_grava_responsavel_e_prazo_nulos()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { descricao = "So descricao", responsavel = "   " }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("responsavel").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("prazo").ValueKind);
        Assert.False(json.RootElement.GetProperty("atrasada").GetBoolean());
    }

    [Theory]
    [InlineData("pendente", "Pendente")]
    [InlineData("em_andamento", "EmAndamento")]
    [InlineData("concluida", "Concluida")]
    [InlineData("  EM_ANDAMENTO ", "EmAndamento")]
    public async Task Post_aceita_cada_status_em_snake_case_e_responde_em_pascal_case(string enviado, string esperado)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { descricao = "X", status = enviado }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(esperado, json.RootElement.GetProperty("status").GetString());
    }

    [Fact]
    public async Task Post_ignora_obraId_atrasada_e_campos_desconhecidos_do_corpo()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId,
            new { obraId = c.ObraBId, descricao = "Eva", atrasada = true, id = Guid.NewGuid(), createdAt = "2000-01-01T00:00:00Z" }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var eva = c.Acoes.Acoes.Single(a => a.Descricao == "Eva");
        Assert.Equal(c.ObraAId, eva.ObraId);
        Assert.True(eva.CreatedAt.Year >= 2026);
    }

    [Fact]
    public async Task Post_aceita_limites_de_tamanho_e_de_prazo()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId,
            new { descricao = new string('a', 300), responsavel = new string('b', 120), prazo = "2000-01-01" })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId,
            new { descricao = "Fim do seculo", prazo = "2100-12-31" })));
    }

    public static TheoryData<string, string> CorposInvalidos => new()
    {
        { "sem descricao", """{ "responsavel": "Maria" }""" },
        { "descricao nula", """{ "descricao": null }""" },
        { "descricao vazia", """{ "descricao": "" }""" },
        { "descricao so espacos", """{ "descricao": "   " }""" },
        { "descricao com 301 caracteres", $$"""{ "descricao": "{{new string('a', 301)}}" }""" },
        { "descricao com NUL", """{ "descricao": "Pedir\u0000cimento" }""" },
        { "descricao com quebra de linha", """{ "descricao": "a\r\nb" }""" },
        { "descricao numerica", """{ "descricao": 123 }""" },
        { "responsavel com 121 caracteres", $$"""{ "descricao": "A", "responsavel": "{{new string('a', 121)}}" }""" },
        { "responsavel com controle", """{ "descricao": "A", "responsavel": "Jo\u0007ao" }""" },
        { "responsavel numerico", """{ "descricao": "A", "responsavel": 5 }""" },
        { "prazo antes de 2000", """{ "descricao": "A", "prazo": "1999-12-31" }""" },
        { "prazo depois de 2100", """{ "descricao": "A", "prazo": "2101-01-01" }""" },
        { "prazo impossivel", """{ "descricao": "A", "prazo": "2025-13-45" }""" },
        { "prazo em outro formato", """{ "descricao": "A", "prazo": "15/06/2026" }""" },
        { "prazo com hora", """{ "descricao": "A", "prazo": "2026-06-15T10:00:00" }""" },
        { "prazo numerico", """{ "descricao": "A", "prazo": 20260615 }""" },
        { "status invalido", """{ "descricao": "A", "status": "feito" }""" },
        { "status vazio", """{ "descricao": "A", "status": "" }""" },
        { "status em pascal case", """{ "descricao": "A", "status": "EmAndamento" }""" },
        { "status numerico", """{ "descricao": "A", "status": 1 }""" },
        { "json quebrado", """{ "descricao": "A" """ },
        { "corpo vazio", "" },
    };

    [Theory]
    [MemberData(nameof(CorposInvalidos))]
    public async Task Post_invalido_retorna_400_nunca_500_e_nao_grava(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Post, Base(c.ObraAId), c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Post_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, Guid.NewGuid(), new { descricao = "Fantasma" }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Listar: ordem, campos, filtros ----------

    [Fact]
    public async Task Get_lista_ordena_concluidas_por_ultimo_depois_prazo_crescente_e_sem_prazo_no_fim()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(
            ["Concluir laje", "Aprovar projeto", "Pedir cimento", "Entregar ART", "Fechar contrato eletrica"],
            await DescricoesAsync(c, c.ObraAId));
    }

    [Fact]
    public async Task Get_lista_e_array_simples_com_todos_os_campos_do_contrato_e_teto_de_500()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId), UserRole.Master, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Array, json.RootElement.ValueKind);
        var laje = json.RootElement.EnumerateArray().Single(e => e.GetProperty("id").GetGuid() == c.LajeId);
        Assert.Equal(c.ObraAId, laje.GetProperty("obraId").GetGuid());
        Assert.Equal("Equipe 1", laje.GetProperty("responsavel").GetString());
        Assert.Equal("2026-10-10", laje.GetProperty("prazo").GetString());
        Assert.Equal("EmAndamento", laje.GetProperty("status").GetString());
        Assert.True(laje.GetProperty("atrasada").GetBoolean());
        Assert.True(laje.TryGetProperty("createdAt", out _));
        Assert.True(laje.TryGetProperty("updatedAt", out _));
        var art = json.RootElement.EnumerateArray().Single(e => e.GetProperty("id").GetGuid() == c.ArtId);
        Assert.Equal(JsonValueKind.Null, art.GetProperty("responsavel").ValueKind);
        Assert.Equal(JsonValueKind.Null, art.GetProperty("prazo").ValueKind);
        Assert.Equal(500, c.Acoes.UltimoLimite);
    }

    [Fact]
    public async Task Get_lista_sem_resultado_retorna_array_vazio()
    {
        var c = await CriarCenarioAsync();

        Assert.Empty(await DescricoesAsync(c, c.ObraAId, "?busca=nada-aqui"));
    }

    [Theory]
    [InlineData("?status=pendente", "Aprovar projeto,Pedir cimento,Entregar ART")]
    [InlineData("?status=em_andamento", "Concluir laje")]
    [InlineData("?status=concluida", "Fechar contrato eletrica")]
    [InlineData("?status=CONCLUIDA", "Fechar contrato eletrica")]
    [InlineData("?status=", "Concluir laje,Aprovar projeto,Pedir cimento,Entregar ART,Fechar contrato eletrica")]
    [InlineData("?status=pendente&busca=cimento", "Pedir cimento")]
    [InlineData("?status=concluida&busca=cimento", "")]
    public async Task Get_filtra_por_status_em_snake_case(string query, string esperados)
    {
        var c = await CriarCenarioAsync();

        var nomes = await DescricoesAsync(c, c.ObraAId, query);

        var esperado = esperados.Length == 0 ? new List<string>() : esperados.Split(',').ToList();
        Assert.Equal(esperado, nomes);
    }

    [Theory]
    [InlineData("?status=feito")]
    [InlineData("?status=EmAndamento")]
    [InlineData("?status=em-andamento")]
    [InlineData("?status=pendente,concluida")]
    public async Task Get_com_status_invalido_retorna_400_so_depois_do_acesso(string query)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraAId) + query, UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(Guid.NewGuid()) + query, UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraAId) + query, UserRole.Client, c.ClienteId)));
    }

    [Theory]
    [InlineData("?busca=cimento", "Pedir cimento")]
    [InlineData("?busca=SILVA", "Pedir cimento")]
    [InlineData("?busca=equipe", "Concluir laje")]
    [InlineData("?busca=prefeitura", "Aprovar projeto")]
    [InlineData("?busca=nao-existe", "")]
    [InlineData("?busca=", "Concluir laje,Aprovar projeto,Pedir cimento,Entregar ART,Fechar contrato eletrica")]
    [InlineData("?busca=%20%20", "Concluir laje,Aprovar projeto,Pedir cimento,Entregar ART,Fechar contrato eletrica")]
    public async Task Get_aplica_busca_em_descricao_e_responsavel(string query, string esperados)
    {
        var c = await CriarCenarioAsync();

        var nomes = await DescricoesAsync(c, c.ObraAId, query);

        var esperado = esperados.Length == 0 ? new List<string>() : esperados.Split(',').ToList();
        Assert.Equal(esperado, nomes);
    }

    [Theory]
    [InlineData("%")]
    [InlineData("_")]
    [InlineData("C_mento")]
    [InlineData("Ped%")]
    public async Task Get_busca_trata_percentual_e_sublinhado_como_texto_literal(string busca)
    {
        var c = await CriarCenarioAsync();

        Assert.Empty(await DescricoesAsync(c, c.ObraAId, "?busca=" + Uri.EscapeDataString(busca)));
    }

    [Fact]
    public async Task Get_busca_acha_percentual_e_sublinhado_literais_na_descricao_e_no_responsavel()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { descricao = "Pagar 30% do sinal", responsavel = "Equipe_Financeiro" }));

        Assert.Equal(["Pagar 30% do sinal"], await DescricoesAsync(c, c.ObraAId, "?busca=" + Uri.EscapeDataString("30%")));
        Assert.Equal(["Pagar 30% do sinal"], await DescricoesAsync(c, c.ObraAId, "?busca=" + Uri.EscapeDataString("e_F")));
    }

    [Fact]
    public async Task Get_com_busca_longa_demais_ou_com_controle_retorna_400_so_depois_do_acesso()
    {
        var c = await CriarCenarioAsync();
        var longa = "?busca=" + new string('a', 151);
        var controle = "?busca=a%00b";

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraAId) + longa, UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraAId) + controle, UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(Guid.NewGuid()) + longa, UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraAId) + longa, UserRole.Client, c.ClienteId)));
    }

    // ---------- Detalhe ----------

    [Fact]
    public async Task Get_por_id_retorna_200_com_o_registro()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.LajeId}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(c.LajeId, json.RootElement.GetProperty("id").GetGuid());
        Assert.Equal(c.ObraAId, json.RootElement.GetProperty("obraId").GetGuid());
        Assert.Equal("Concluir laje", json.RootElement.GetProperty("descricao").GetString());
        Assert.Equal("EmAndamento", json.RootElement.GetProperty("status").GetString());
        Assert.True(json.RootElement.GetProperty("atrasada").GetBoolean());
    }

    [Fact]
    public async Task Get_por_id_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId)));
    }

    // ---------- Atualizar (substituicao completa) ----------

    [Fact]
    public async Task Put_substitui_todos_os_campos_e_audita_so_o_id()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.PedirCimentoId}", UserRole.Admin, c.AtorId,
            new { obraId = c.ObraBId, descricao = "  Pedir cimento CP-II  ", responsavel = " Fornecedor Souza ", prazo = "2026-11-05", status = "em_andamento" }));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(c.PedirCimentoId, json.RootElement.GetProperty("id").GetGuid());
        Assert.Equal(c.ObraAId, json.RootElement.GetProperty("obraId").GetGuid());
        Assert.Equal("Pedir cimento CP-II", json.RootElement.GetProperty("descricao").GetString());
        Assert.Equal("Fornecedor Souza", json.RootElement.GetProperty("responsavel").GetString());
        Assert.Equal("2026-11-05", json.RootElement.GetProperty("prazo").GetString());
        Assert.Equal("EmAndamento", json.RootElement.GetProperty("status").GetString());

        Assert.Equal(6, c.Acoes.Acoes.Count);
        var gravada = c.Acoes.Acoes.Single(a => a.Id == c.PedirCimentoId);
        Assert.Equal(c.ObraAId, gravada.ObraId);
        Assert.Equal(ProximaAcao.EmAndamento, gravada.Status);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("proxima_acao_atualizada", log.Acao);
        Assert.Equal("proxima_acao", log.Entidade);
        Assert.Equal(c.PedirCimentoId, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
        // As outras acoes nao foram tocadas.
        Assert.Equal("Acao da obra B", c.Acoes.Acoes.Single(a => a.Id == c.AcaoBId).Descricao);
        Assert.Equal("Concluir laje", c.Acoes.Acoes.Single(a => a.Id == c.LajeId).Descricao);
    }

    [Fact]
    public async Task Put_sem_responsavel_e_sem_prazo_limpa_os_dois_campos()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.PedirCimentoId}", UserRole.Admin, c.AtorId,
            new { descricao = "Pedir cimento", status = "pendente" }));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var gravada = c.Acoes.Acoes.Single(a => a.Id == c.PedirCimentoId);
        Assert.Null(gravada.Responsavel);
        Assert.Null(gravada.Prazo);
    }

    [Fact]
    public async Task Status_transita_livremente_em_qualquer_direcao_sem_409()
    {
        var c = await CriarCenarioAsync();
        var rota = $"{Base(c.ObraAId)}/{c.ContratoId}";

        // Concluida -> pendente -> em andamento -> concluida -> em andamento.
        foreach (var status in new[] { "pendente", "em_andamento", "concluida", "em_andamento" })
        {
            Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(HttpMethod.Put, rota, UserRole.Admin, c.AtorId, new { descricao = "Fechar contrato eletrica", status })));
        }

        Assert.Equal(ProximaAcao.EmAndamento, c.Acoes.Acoes.Single(a => a.Id == c.ContratoId).Status);
    }

    [Fact]
    public async Task Put_inexistente_retorna_404_mesmo_com_corpo_invalido()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { descricao = "X", status = "pendente" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { descricao = "" })));

        AssertNadaMudou(c);
    }

    public static TheoryData<string, string> CorposPutInvalidos => new()
    {
        { "sem status", """{ "descricao": "A" }""" },
        { "status nulo", """{ "descricao": "A", "status": null }""" },
        { "status vazio", """{ "descricao": "A", "status": "" }""" },
        { "status invalido", """{ "descricao": "A", "status": "feito" }""" },
        { "sem descricao", """{ "status": "pendente" }""" },
        { "descricao vazia", """{ "descricao": "", "status": "pendente" }""" },
        { "descricao com 301 caracteres", $$"""{ "descricao": "{{new string('a', 301)}}", "status": "pendente" }""" },
        { "descricao com controle", """{ "descricao": "a\tb", "status": "pendente" }""" },
        { "responsavel com 121 caracteres", $$"""{ "descricao": "A", "responsavel": "{{new string('a', 121)}}", "status": "pendente" }""" },
        { "responsavel com NUL", """{ "descricao": "A", "responsavel": "x\u0000", "status": "pendente" }""" },
        { "prazo antes de 2000", """{ "descricao": "A", "prazo": "1999-12-31", "status": "pendente" }""" },
        { "prazo depois de 2100", """{ "descricao": "A", "prazo": "2101-01-01", "status": "pendente" }""" },
        { "prazo invalido", """{ "descricao": "A", "prazo": "amanha", "status": "pendente" }""" },
        { "json quebrado", """{ "descricao": """ },
    };

    [Theory]
    [MemberData(nameof(CorposPutInvalidos))]
    public async Task Put_invalido_retorna_400_nunca_500_e_nao_altera(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.PedirCimentoId}", c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.PedirCimentoId}", UserRole.Master, Guid.NewGuid(), new { descricao = "Fantasma", status = "pendente" }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Remover ----------

    [Fact]
    public async Task Delete_retorna_204_audita_e_repetir_retorna_404()
    {
        var c = await CriarCenarioAsync();
        var rota = $"{Base(c.ObraAId)}/{c.ArtId}";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));

        Assert.DoesNotContain(c.Acoes.Acoes, a => a.Id == c.ArtId);
        Assert.Equal(5, c.Acoes.Acoes.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("proxima_acao_removida", log.Acao);
        Assert.Equal("proxima_acao", log.Entidade);
        Assert.Equal(c.ArtId, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));
        Assert.Single(c.Logs.Logs);
    }

    [Fact]
    public async Task Delete_inexistente_retorna_404_e_nao_audita()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Master, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Delete_com_token_de_usuario_inexistente_retorna_401_e_nao_remove()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.ArtId}", UserRole.Admin, Guid.NewGuid()));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Atrasada (calculada no service, fuso Sao Paulo) ----------

    private static async Task<bool> AtrasadaAsync(Cenario c, Guid obraId, Guid id)
    {
        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(obraId)}/{id}", UserRole.Admin, c.AtorId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("atrasada").GetBoolean();
    }

    [Fact]
    public async Task Atrasada_so_com_prazo_vencido_e_status_diferente_de_concluida()
    {
        var c = await CriarCenarioAsync();

        Assert.True(await AtrasadaAsync(c, c.ObraAId, c.LajeId));            // prazo 10/10, em andamento
        Assert.False(await AtrasadaAsync(c, c.ObraAId, c.PedirCimentoId));   // prazo 25/10 (futuro)
        Assert.False(await AtrasadaAsync(c, c.ObraAId, c.ArtId));            // sem prazo
        Assert.False(await AtrasadaAsync(c, c.ObraAId, c.ContratoId));       // prazo vencido, mas concluida
        Assert.False(await AtrasadaAsync(c, c.ObraAId, c.ProjetoId));        // prazo = hoje: ainda no prazo
    }

    [Fact]
    public async Task Atrasada_na_lista_marca_so_as_vencidas_nao_concluidas()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId), UserRole.Admin, c.AtorId));
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        var atrasadas = json.RootElement.EnumerateArray()
            .Where(e => e.GetProperty("atrasada").GetBoolean())
            .Select(e => e.GetProperty("descricao").GetString())
            .ToList();
        Assert.Equal(["Concluir laje"], atrasadas);
    }

    [Fact]
    public async Task Concluir_uma_acao_vencida_tira_a_marca_de_atrasada()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.LajeId}", UserRole.Admin, c.AtorId,
            new { descricao = "Concluir laje", responsavel = "Equipe 1", prazo = "2026-10-10", status = "concluida" }));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.False(json.RootElement.GetProperty("atrasada").GetBoolean());
        Assert.False(await AtrasadaAsync(c, c.ObraAId, c.LajeId));
    }

    [Fact]
    public async Task Post_com_prazo_ja_vencido_nasce_atrasado_e_concluido_nao()
    {
        var c = await CriarCenarioAsync();

        using var vencida = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { descricao = "Vencida", prazo = "2026-10-19" }));
        using var concluida = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { descricao = "Feita", prazo = "2026-10-19", status = "concluida" }));

        using var jsonVencida = JsonDocument.Parse(await vencida.Content.ReadAsStringAsync());
        using var jsonConcluida = JsonDocument.Parse(await concluida.Content.ReadAsStringAsync());
        Assert.True(jsonVencida.RootElement.GetProperty("atrasada").GetBoolean());
        Assert.False(jsonConcluida.RootElement.GetProperty("atrasada").GetBoolean());
    }

    [Fact]
    public async Task Hoje_usa_a_data_de_sao_paulo_de_noite_quando_ja_e_amanha_em_utc()
    {
        // 2026-10-21 02:30 UTC = 2026-10-20 23:30 em Sao Paulo: hoje ainda e 20/10, entao o prazo 20/10 NAO esta atrasado.
        var c = await CriarCenarioAsync(new DateTimeOffset(2026, 10, 21, 2, 30, 0, TimeSpan.Zero));

        Assert.False(await AtrasadaAsync(c, c.ObraAId, c.ProjetoId));
    }

    [Fact]
    public async Task Hoje_usa_a_data_de_sao_paulo_de_madrugada_quando_ainda_e_ontem_em_sp()
    {
        // 2026-10-20 02:30 UTC = 2026-10-19 23:30 em Sao Paulo: hoje e 19/10; prazo 20/10 ainda nao venceu.
        var c = await CriarCenarioAsync(new DateTimeOffset(2026, 10, 20, 2, 30, 0, TimeSpan.Zero));

        Assert.False(await AtrasadaAsync(c, c.ObraAId, c.ProjetoId));
    }

    [Fact]
    public async Task Prazo_vence_quando_a_data_de_sao_paulo_passa_dele()
    {
        // 2026-10-21 03:00 UTC = 2026-10-21 00:00 em Sao Paulo: hoje e 21/10, entao o prazo 20/10 venceu.
        var c = await CriarCenarioAsync(new DateTimeOffset(2026, 10, 21, 3, 0, 0, TimeSpan.Zero));

        Assert.True(await AtrasadaAsync(c, c.ObraAId, c.ProjetoId));
    }

    // ---------- Auditoria sem dado livre ----------

    [Fact]
    public async Task Auditoria_nunca_leva_descricao_nem_responsavel()
    {
        var c = await CriarCenarioAsync();

        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { descricao = "Segredo Silva", responsavel = "Fulano Sigiloso" }));
        await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.PedirCimentoId}", UserRole.Admin, c.AtorId, new { descricao = "Outro Texto", responsavel = "Beltrano", status = "concluida" }));
        await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.ArtId}", UserRole.Admin, c.AtorId));

        Assert.Equal(
            ["proxima_acao_criada", "proxima_acao_atualizada", "proxima_acao_removida"],
            c.Logs.Logs.Select(l => l.Acao).ToList());
        Assert.All(c.Logs.Logs, l =>
        {
            var tudo = $"{l.Acao}|{l.Entidade}|{l.Detalhes}";
            foreach (var livre in new[] { "Segredo", "Sigiloso", "Outro Texto", "Beltrano", "cimento", "Silva", "ART" })
            {
                Assert.DoesNotContain(livre, tudo, StringComparison.OrdinalIgnoreCase);
            }
        });
    }
}

/// <summary>Regras puras do modulo, sem HTTP: calculo de "atrasada" e vocabulario de status.</summary>
public sealed class ProximaAcaoCalculoTests
{
    private static readonly DateOnly Hoje = new(2026, 10, 20);

    [Theory]
    [InlineData("2026-10-19", ProximaAcao.Pendente, true)]
    [InlineData("2026-10-19", ProximaAcao.EmAndamento, true)]
    [InlineData("2026-10-19", ProximaAcao.Concluida, false)]
    [InlineData("2026-10-20", ProximaAcao.Pendente, false)]
    [InlineData("2026-10-20", ProximaAcao.EmAndamento, false)]
    [InlineData("2026-10-21", ProximaAcao.Pendente, false)]
    [InlineData("2000-01-01", ProximaAcao.Pendente, true)]
    [InlineData("2100-12-31", ProximaAcao.Pendente, false)]
    public void CalcularAtrasada_so_com_prazo_estritamente_anterior_a_hoje_e_nao_concluida(string prazo, string status, bool esperado)
    {
        Assert.Equal(esperado, ProximaAcaoService.CalcularAtrasada(DateOnly.Parse(prazo), status, Hoje));
    }

    [Theory]
    [InlineData(ProximaAcao.Pendente)]
    [InlineData(ProximaAcao.EmAndamento)]
    [InlineData(ProximaAcao.Concluida)]
    public void CalcularAtrasada_sem_prazo_nunca_e_atrasada(string status)
    {
        Assert.False(ProximaAcaoService.CalcularAtrasada(null, status, Hoje));
    }

    [Theory]
    [InlineData("pendente", ProximaAcao.Pendente)]
    [InlineData("em_andamento", ProximaAcao.EmAndamento)]
    [InlineData("concluida", ProximaAcao.Concluida)]
    [InlineData("  Concluida ", ProximaAcao.Concluida)]
    [InlineData("EM_ANDAMENTO", ProximaAcao.EmAndamento)]
    public void Normalizar_aceita_snake_case_aparado_e_sem_diferenciar_caixa(string texto, string esperado)
    {
        Assert.Equal(esperado, ProximaAcaoStatusRegras.Normalizar(texto));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("EmAndamento")]
    [InlineData("em andamento")]
    [InlineData("feito")]
    public void Normalizar_rejeita_o_que_nao_e_status(string? texto)
    {
        Assert.Null(ProximaAcaoStatusRegras.Normalizar(texto));
    }

    [Theory]
    [InlineData(ProximaAcao.Pendente, "Pendente")]
    [InlineData(ProximaAcao.EmAndamento, "EmAndamento")]
    [InlineData(ProximaAcao.Concluida, "Concluida")]
    public void ParaResposta_devolve_pascal_case(string status, string esperado)
    {
        Assert.Equal(esperado, ProximaAcaoStatusRegras.ParaResposta(status));
    }

    [Theory]
    [InlineData(null, true, null)]
    [InlineData("", true, null)]
    [InlineData("  ", true, null)]
    [InlineData("concluida", true, ProximaAcao.Concluida)]
    [InlineData("feito", false, null)]
    public void TryParseFiltroStatus_vazio_e_sem_filtro_e_invalido_e_recusado(string? texto, bool valido, string? esperado)
    {
        Assert.Equal(valido, ProximaAcaoService.TryParseFiltroStatus(texto, out var status));
        Assert.Equal(esperado, status);
    }
}
