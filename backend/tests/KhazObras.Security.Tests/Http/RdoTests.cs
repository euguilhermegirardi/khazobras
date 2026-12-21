using System.Net;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Rdo;
using KhazObras.Application.Services;
using KhazObras.Application.Validators;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using KhazObras.Security.Tests.Fakes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace KhazObras.Security.Tests.Http;

/// <summary>
/// Modulo RDO (diario de obra; SPEC secao 6 item 6), POR OBRA: pipeline HTTP real com repositorios em memoria e relogio fixo.
/// Ordem em todas as rotas: obra (404) -> acesso (403) -> parametros da query (400) / RDO DESTA obra (404) -> corpo (400) ->
/// duplicata (409) -> escrita. Politica AdminOrMaster (401 sem token, 403 Client em TODAS as rotas, com e sem corpo, sem vazar nada),
/// IDOR entre obras (404 e nada muda), CRUD completo, validacao (400, nunca 500), duplicata (409, inclusive a corrida detectada so na
/// gravacao), paginacao e periodo, totalPessoas, resumo truncado, auditoria so com ids e nomes de campos e a garantia (reflexao) de
/// que o cliente nunca alcanca os DTOs do RDO.
///
/// Nao existe teste de "Admin sem acesso a obra": o modelo de acesso (ObraAccessService) libera toda obra existente para Admin e Master;
/// o 403 vem da politica AdminOrMaster (Client). Se esse modelo mudar, estes testes devem ganhar o caso.
/// O SQL real (JSONB, LIMIT/OFFSET, violacao de UNIQUE) mora no repositorio e nao e exercitado aqui (sem banco).
/// </summary>
public sealed class RdoTests : IClassFixture<ApiFactory>
{
    // 2026-10-20 15:00 UTC = 12:00 em Sao Paulo: "hoje" e 2026-10-20.
    private static readonly DateTimeOffset AgoraPadrao = new(2026, 10, 20, 15, 0, 0, TimeSpan.Zero);

    private readonly ApiFactory _factory;

    public RdoTests(ApiFactory factory) => _factory = factory;

    private sealed class RelogioFixo : TimeProvider
    {
        private readonly DateTimeOffset _agora;

        public RelogioFixo(DateTimeOffset agora) => _agora = agora;

        public override DateTimeOffset GetUtcNow() => _agora;
    }

    private sealed record Cenario(
        HttpClient Client,
        FakeRdoRepository Rdos,
        FakeLogAuditoriaRepository Logs,
        Guid AtorId,
        Guid OutroAtorId,
        Guid ClienteId,
        Guid ObraAId,
        Guid ObraBId,
        Guid R15Id,
        Guid R16Id,
        Guid R17Id,
        Guid R18Id,
        Guid RbId);

    /// <summary>
    /// Obra A (hoje = 2026-10-20): RDOs dos dias 15 (autor "Eng. Ator", equipe Pedreiro 4 + Servente 2 = 6 pessoas), 16 (chuva, parada, sem
    /// equipe, com ocorrencias e observacoes), 17 (servicos com 250 caracteres) e 18. Obra B: um RDO no dia 15 com texto marcador. Ator
    /// Admin e outro ator Master sem vinculo a nenhuma obra; Client vinculado a obra A.
    /// </summary>
    private async Task<Cenario> CriarCenarioAsync(DateTimeOffset? agora = null)
    {
        var rdos = new FakeRdoRepository();
        var logs = new FakeLogAuditoriaRepository();
        var obras = new FakeObraRepository();
        var vinculos = new FakeUserObraRepository();
        var usuarios = new FakeUserRepository();

        var obraAId = Guid.NewGuid();
        var obraBId = Guid.NewGuid();
        await obras.CreateAsync(new Obra { Id = obraAId, Nome = "Obra A", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });
        await obras.CreateAsync(new Obra { Id = obraBId, Nome = "Obra B", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });

        var atorId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(atorId, "ator@example.com", UserRole.Admin));
        var outroAtorId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(outroAtorId, "outro@example.com", UserRole.Master));
        var clienteId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(clienteId, "cliente@example.com", UserRole.Client));
        await vinculos.LinkAsync(clienteId, obraAId);
        rdos.Autores[atorId] = "Eng. Ator";
        rdos.Autores[outroAtorId] = "Outro Engenheiro";

        var t0 = new DateTime(2026, 10, 1, 12, 0, 0, DateTimeKind.Utc);
        var r15 = Guid.NewGuid();
        var r16 = Guid.NewGuid();
        var r17 = Guid.NewGuid();
        var r18 = Guid.NewGuid();
        var rb = Guid.NewGuid();
        rdos.Semear(NovoRdo(r15, obraAId, new DateOnly(2026, 10, 15), Rdo.ClimaSol, Rdo.ClimaNublado, Rdo.CondicaoNormal,
            [new RdoEquipeItem("Pedreiro", 4), new RdoEquipeItem("Servente", 2)], "Concretagem da laje", null, null, atorId, t0));
        rdos.Semear(NovoRdo(r16, obraAId, new DateOnly(2026, 10, 16), Rdo.ClimaChuva, Rdo.ClimaChuvaForte, Rdo.CondicaoParalisado,
            [], "Chuva forte, obra parada", "Alagamento no subsolo", "Avisar o cliente", null, t0.AddMinutes(1)));
        rdos.Semear(NovoRdo(r17, obraAId, new DateOnly(2026, 10, 17), Rdo.ClimaSol, Rdo.ClimaSol, Rdo.CondicaoParcial,
            [new RdoEquipeItem("Eletricista", 1)], new string('s', 250), null, null, null, t0.AddMinutes(2)));
        rdos.Semear(NovoRdo(r18, obraAId, new DateOnly(2026, 10, 18), Rdo.ClimaNublado, Rdo.ClimaSol, Rdo.CondicaoNormal,
            [new RdoEquipeItem("Pedreiro", 3)], "Alvenaria do segundo pavimento", null, null, null, t0.AddMinutes(3)));
        rdos.Semear(NovoRdo(rb, obraBId, new DateOnly(2026, 10, 15), Rdo.ClimaSol, Rdo.ClimaSol, Rdo.CondicaoNormal,
            [new RdoEquipeItem("Carpinteiro", 9)], "Segredo da obra B", "Ocorrencia da obra B", null, null, t0.AddMinutes(4)));

        var relogio = new RelogioFixo(agora ?? AgoraPadrao);

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IRdoRepository>(rdos);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<IUserRepository>(usuarios);
                services.AddSingleton<TimeProvider>(relogio);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, rdos, logs, atorId, outroAtorId, clienteId, obraAId, obraBId, r15, r16, r17, r18, rb);
    }

    private static Rdo NovoRdo(
        Guid id, Guid obraId, DateOnly data, string manha, string tarde, string condicao, List<RdoEquipeItem> equipe,
        string servicos, string? ocorrencias, string? observacoes, Guid? autorId, DateTime criadoEm) => new()
    {
        Id = id,
        ObraId = obraId,
        Data = data,
        ClimaManha = manha,
        ClimaTarde = tarde,
        CondicaoTrabalho = condicao,
        Equipe = equipe,
        ServicosExecutados = servicos,
        Ocorrencias = ocorrencias,
        Observacoes = observacoes,
        CreatedByUserId = autorId,
        CreatedAt = criadoEm,
        UpdatedAt = criadoEm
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

    // ---------- Corpos ----------

    private static readonly (string Campo, string Json)[] CorpoBase =
    [
        ("data", "\"2026-10-19\""),
        ("climaManha", "\"sol\""),
        ("climaTarde", "\"nublado\""),
        ("condicaoTrabalho", "\"normal\""),
        ("equipe", "[{\"funcao\":\"Pedreiro\",\"quantidade\":3}]"),
        ("servicosExecutados", "\"Alvenaria\""),
    ];

    /// <summary>Corpo valido (dia 19, livre em toda obra do cenario) com ajustes: Json nulo remove o campo.</summary>
    private static string Corpo(params (string Campo, string? Json)[] ajustes)
    {
        var campos = CorpoBase.ToDictionary(c => c.Campo, c => (string?)c.Json);
        foreach (var (campo, json) in ajustes)
        {
            campos[campo] = json;
        }

        return "{" + string.Join(",", campos.Where(c => c.Value is not null).Select(c => $"\"{c.Key}\":{c.Value}")) + "}";
    }

    private static string Texto(string valor) => JsonSerializer.Serialize(valor);

    private static string Equipe(int itens) =>
        "[" + string.Join(",", Enumerable.Range(0, itens).Select(i => $"{{\"funcao\":\"Funcao{i}\",\"quantidade\":1}}")) + "]";

    // ---------- Pedidos ----------

    private static HttpRequestMessage Pedido(HttpMethod metodo, string rota, UserRole? role, Guid? atorId = null, string? json = null)
    {
        var request = new HttpRequestMessage(metodo, rota);
        if (role is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value, atorId));
        }

        if (json is not null)
        {
            request.Content = new StringContent(json, Encoding.UTF8, "application/json");
        }

        return request;
    }

    private static async Task<HttpStatusCode> EnviarAsync(Cenario c, HttpRequestMessage request)
    {
        using var response = await c.Client.SendAsync(request);
        return response.StatusCode;
    }

    private static string Base(Guid obraId) => $"/obras/{obraId}/rdo";

    private static async Task<JsonDocument> LerJsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync());

    /// <summary>Datas (yyyy-MM-dd) da lista, na ordem devolvida.</summary>
    private static async Task<List<string?>> DatasAsync(Cenario c, Guid obraId, string query = "")
    {
        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(obraId) + query, UserRole.Admin, c.AtorId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = await LerJsonAsync(response);
        return json.RootElement.GetProperty("items").EnumerateArray().Select(e => e.GetProperty("data").GetString()).ToList();
    }

    private static void AssertNadaMudou(Cenario c)
    {
        Assert.Equal(0, c.Rdos.Gravacoes);
        Assert.Equal(5, c.Rdos.Rdos.Count);
        var r15 = c.Rdos.Rdos.Single(r => r.Id == c.R15Id);
        Assert.Equal("Concretagem da laje", r15.ServicosExecutados);
        Assert.Equal(new DateOnly(2026, 10, 15), r15.Data);
        Assert.Equal(2, r15.Equipe.Count);
        Assert.Equal(c.ObraAId, r15.ObraId);
        var rb = c.Rdos.Rdos.Single(r => r.Id == c.RbId);
        Assert.Equal("Segredo da obra B", rb.ServicosExecutados);
        Assert.Equal(c.ObraBId, rb.ObraId);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- 401 / 403 em TODAS as rotas ----------

    /// <summary>As cinco rotas contra a obra A (DELETE mira o dia 17; PUT e GET detalhe, o dia 15; POST e PUT usam o dia 19, livre).</summary>
    private static HttpRequestMessage Rota(string nome, Cenario c, UserRole? role) => nome switch
    {
        "GET lista" => Pedido(HttpMethod.Get, Base(c.ObraAId), role, c.AtorId),
        "GET detalhe" => Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.R15Id}", role, c.AtorId),
        "POST" => Pedido(HttpMethod.Post, Base(c.ObraAId), role, c.AtorId, Corpo()),
        "PUT" => Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R15Id}", role, c.AtorId, Corpo()),
        "DELETE" => Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.R17Id}", role, c.AtorId),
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
        Assert.Equal(0, c.Rdos.Leituras);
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
        Assert.DoesNotContain("Concretagem", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Pedreiro", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Alagamento", corpo, StringComparison.OrdinalIgnoreCase);
        AssertNadaMudou(c);
        Assert.Equal(0, c.Rdos.Leituras);
    }

    [Theory]
    [InlineData("POST")]
    [InlineData("PUT")]
    public async Task Cliente_sem_corpo_recebe_403_e_nao_400(string metodo)
    {
        var c = await CriarCenarioAsync();
        var rota = metodo == "POST" ? Base(c.ObraAId) : $"{Base(c.ObraAId)}/{c.R15Id}";

        var status = await EnviarAsync(c, Pedido(new HttpMethod(metodo), rota, UserRole.Client, c.ClienteId));

        Assert.Equal(HttpStatusCode.Forbidden, status);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Cliente_em_obra_inexistente_ou_de_outra_obra_recebe_403_sem_revelar_nada()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(Guid.NewGuid()), UserRole.Client, c.ClienteId)));
        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraBId), UserRole.Client, c.ClienteId)));
        Assert.Equal(0, c.Rdos.Leituras);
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
        var invalido = Corpo(("data", "\"2100-01-01\""), ("climaManha", "\"neve\""));

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(obra), role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(obra) + "?pageSize=0&dataInicio=x", role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(obra)}/{c.R15Id}", role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(obra), role, c.AtorId, invalido)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(obra)}/{c.R15Id}", role, c.AtorId, invalido)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(obra)}/{c.R17Id}", role, c.AtorId)));

        AssertNadaMudou(c);
    }

    // ---------- IDOR: RDO de OUTRA obra ----------

    [Fact]
    public async Task Get_de_rdo_de_outra_obra_retorna_404_sem_vazar()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.RbId}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var corpo = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Segredo", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("obra B", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraBId)}/{c.R15Id}", UserRole.Master, c.AtorId)));
    }

    [Fact]
    public async Task Put_de_rdo_de_outra_obra_retorna_404_mesmo_com_corpo_invalido_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.RbId}", UserRole.Admin, c.AtorId, Corpo(("servicosExecutados", Texto("Invadido"))))));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.RbId}", UserRole.Admin, c.AtorId, Corpo(("data", "\"2100-01-01\"")))));
        // Mesmo mirando uma data livre ou ocupada da obra de destino: continua 404, nao 409.
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.RbId}", UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-15\"")))));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Delete_de_rdo_de_outra_obra_retorna_404_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.RbId}", UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraBId)}/{c.R17Id}", UserRole.Master, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Lista_de_uma_obra_nunca_traz_rdo_de_outra()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(["2026-10-15"], await DatasAsync(c, c.ObraBId));
        Assert.Equal(["2026-10-18", "2026-10-17", "2026-10-16", "2026-10-15"], await DatasAsync(c, c.ObraAId));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId), UserRole.Admin, c.AtorId));
        var texto = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Segredo", texto, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Carpinteiro", texto, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Get_por_id_so_acha_na_obra_certa_com_a_mesma_data_em_duas_obras()
    {
        var c = await CriarCenarioAsync();

        // Obra A e obra B tem RDO no dia 15: cada rota devolve o da propria obra.
        using var daA = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Admin, c.AtorId));
        using var daB = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraBId)}/{c.RbId}", UserRole.Admin, c.AtorId));
        using var jsonA = await LerJsonAsync(daA);
        using var jsonB = await LerJsonAsync(daB);

        Assert.Equal("Concretagem da laje", jsonA.RootElement.GetProperty("servicosExecutados").GetString());
        Assert.Equal("Segredo da obra B", jsonB.RootElement.GetProperty("servicosExecutados").GetString());
    }

    // ---------- Criar ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Post_retorna_201_com_location_aparado_totalPessoas_e_audita_so_o_id(UserRole role)
    {
        var c = await CriarCenarioAsync();
        var corpo = Corpo(
            ("equipe", "[{\"funcao\":\" Pedreiro \",\"quantidade\":3},{\"funcao\":\"Servente\",\"quantidade\":5}]"),
            ("servicosExecutados", Texto("  Alvenaria do bloco B  ")),
            ("ocorrencias", Texto("   ")),
            ("observacoes", Texto("  Material atrasou  ")));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), role, c.AtorId, corpo));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = await LerJsonAsync(response);
        var raiz = json.RootElement;
        var id = raiz.GetProperty("id").GetGuid();
        Assert.Equal($"{Base(c.ObraAId)}/{id}", response.Headers.Location!.OriginalString);
        Assert.Equal(c.ObraAId, raiz.GetProperty("obraId").GetGuid());
        Assert.Equal("2026-10-19", raiz.GetProperty("data").GetString());
        Assert.Equal("Sol", raiz.GetProperty("climaManha").GetString());
        Assert.Equal("Nublado", raiz.GetProperty("climaTarde").GetString());
        Assert.Equal("Normal", raiz.GetProperty("condicaoTrabalho").GetString());
        var equipe = raiz.GetProperty("equipe").EnumerateArray().ToList();
        Assert.Equal(2, equipe.Count);
        Assert.Equal("Pedreiro", equipe[0].GetProperty("funcao").GetString());
        Assert.Equal(3, equipe[0].GetProperty("quantidade").GetInt32());
        Assert.Equal(8, raiz.GetProperty("totalPessoas").GetInt32());
        Assert.Equal("Alvenaria do bloco B", raiz.GetProperty("servicosExecutados").GetString());
        Assert.Equal(JsonValueKind.Null, raiz.GetProperty("ocorrencias").ValueKind);
        Assert.Equal("Material atrasou", raiz.GetProperty("observacoes").GetString());
        Assert.Equal("Eng. Ator", raiz.GetProperty("criadoPor").GetString());
        Assert.True(raiz.TryGetProperty("createdAt", out _));
        Assert.True(raiz.TryGetProperty("updatedAt", out _));

        Assert.Equal(6, c.Rdos.Rdos.Count);
        var gravado = c.Rdos.Rdos.Single(r => r.Id == id);
        Assert.Equal(Rdo.ClimaSol, gravado.ClimaManha);
        Assert.Equal(Rdo.ClimaNublado, gravado.ClimaTarde);
        Assert.Equal(Rdo.CondicaoNormal, gravado.CondicaoTrabalho);
        Assert.Null(gravado.Ocorrencias);
        Assert.Equal(c.AtorId, gravado.CreatedByUserId);
        Assert.Equal(c.ObraAId, gravado.ObraId);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("rdo_criado", log.Acao);
        Assert.Equal("rdo", log.Entidade);
        Assert.Equal(id, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Post_so_com_os_campos_obrigatorios_grava_equipe_vazia_e_opcionais_nulos()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, Corpo(("equipe", null))));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = await LerJsonAsync(response);
        Assert.Empty(json.RootElement.GetProperty("equipe").EnumerateArray());
        Assert.Equal(0, json.RootElement.GetProperty("totalPessoas").GetInt32());
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("ocorrencias").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("observacoes").ValueKind);
    }

    [Theory]
    [InlineData("sol", "Sol")]
    [InlineData("nublado", "Nublado")]
    [InlineData("chuva", "Chuva")]
    [InlineData("chuva_forte", "ChuvaForte")]
    [InlineData("  CHUVA_FORTE ", "ChuvaForte")]
    public async Task Post_aceita_cada_clima_em_snake_case_e_responde_em_pascal_case(string enviado, string esperado)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId,
            Corpo(("climaManha", Texto(enviado)), ("climaTarde", Texto(enviado)))));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = await LerJsonAsync(response);
        Assert.Equal(esperado, json.RootElement.GetProperty("climaManha").GetString());
        Assert.Equal(esperado, json.RootElement.GetProperty("climaTarde").GetString());
    }

    [Theory]
    [InlineData("normal", "Normal")]
    [InlineData("parcial", "Parcial")]
    [InlineData("paralisado", "Paralisado")]
    public async Task Post_aceita_cada_condicao_de_trabalho(string enviado, string esperado)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, Corpo(("condicaoTrabalho", Texto(enviado)))));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = await LerJsonAsync(response);
        Assert.Equal(esperado, json.RootElement.GetProperty("condicaoTrabalho").GetString());
    }

    [Fact]
    public async Task Post_ignora_obraId_totalPessoas_criadoPor_e_campos_desconhecidos_do_corpo()
    {
        var c = await CriarCenarioAsync();
        var corpo = Corpo(("obraId", $"\"{c.ObraBId}\""), ("id", $"\"{Guid.NewGuid()}\""), ("totalPessoas", "999"),
            ("criadoPor", "\"Fulano\""), ("createdAt", "\"2000-01-01T00:00:00Z\""));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, corpo));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = await LerJsonAsync(response);
        Assert.Equal(3, json.RootElement.GetProperty("totalPessoas").GetInt32());
        Assert.Equal("Eng. Ator", json.RootElement.GetProperty("criadoPor").GetString());
        var novo = c.Rdos.Rdos.Single(r => r.Id == json.RootElement.GetProperty("id").GetGuid());
        Assert.Equal(c.ObraAId, novo.ObraId);
        Assert.True(novo.CreatedAt.Year >= 2026);
    }

    public static TheoryData<string, string> CorposAceitos => new()
    {
        { "data de hoje", Corpo(("data", "\"2026-10-20\"")) },
        { "data minima 2000-01-01", Corpo(("data", "\"2000-01-01\"")) },
        { "equipe vazia", Corpo(("equipe", "[]")) },
        { "equipe nula", Corpo(("equipe", "null")) },
        { "equipe com 30 itens", Corpo(("equipe", Equipe(30))) },
        { "quantidade 1", Corpo(("equipe", "[{\"funcao\":\"A\",\"quantidade\":1}]")) },
        { "quantidade 999", Corpo(("equipe", "[{\"funcao\":\"A\",\"quantidade\":999}]")) },
        { "funcao com 80 caracteres", Corpo(("equipe", $"[{{\"funcao\":\"{new string('f', 80)}\",\"quantidade\":2}}]")) },
        { "funcoes parecidas mas distintas", Corpo(("equipe", "[{\"funcao\":\"Pedreiro\",\"quantidade\":1},{\"funcao\":\"Pedreiro 2\",\"quantidade\":1}]")) },
        { "servicos com 4000 caracteres", Corpo(("servicosExecutados", Texto(new string('a', 4000)))) },
        { "servicos com quebra de linha", Corpo(("servicosExecutados", Texto("Linha 1\r\nLinha 2\tcom tab"))) },
        { "ocorrencias com 4000 caracteres", Corpo(("ocorrencias", Texto(new string('o', 4000)))) },
        { "observacoes com 2000 caracteres", Corpo(("observacoes", Texto(new string('b', 2000)))) },
        { "ocorrencias nulas", Corpo(("ocorrencias", "null")) },
    };

    [Theory]
    [MemberData(nameof(CorposAceitos))]
    public async Task Post_aceita_os_limites(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, json));

        Assert.True(status == HttpStatusCode.Created, $"{caso}: esperado 201, veio {(int)status}");
    }

    public static TheoryData<string, string> CorposInvalidos => new()
    {
        { "sem data", Corpo(("data", null)) },
        { "data nula", Corpo(("data", "null")) },
        { "data futura (amanha)", Corpo(("data", "\"2026-10-21\"")) },
        { "data muito futura", Corpo(("data", "\"2100-01-01\"")) },
        { "data antes de 2000", Corpo(("data", "\"1999-12-31\"")) },
        { "data impossivel", Corpo(("data", "\"2026-13-45\"")) },
        { "data em outro formato", Corpo(("data", "\"19/10/2026\"")) },
        { "data com hora", Corpo(("data", "\"2026-10-19T10:00:00\"")) },
        { "data numerica", Corpo(("data", "20261019")) },
        { "sem climaManha", Corpo(("climaManha", null)) },
        { "climaManha vazio", Corpo(("climaManha", "\"\"")) },
        { "climaManha invalido", Corpo(("climaManha", "\"neve\"")) },
        { "climaManha em pascal case", Corpo(("climaManha", "\"ChuvaForte\"")) },
        { "climaManha com hifen", Corpo(("climaManha", "\"chuva-forte\"")) },
        { "climaManha numerico", Corpo(("climaManha", "1")) },
        { "sem climaTarde", Corpo(("climaTarde", null)) },
        { "climaTarde invalido", Corpo(("climaTarde", "\"granizo\"")) },
        { "sem condicaoTrabalho", Corpo(("condicaoTrabalho", null)) },
        { "condicaoTrabalho invalida", Corpo(("condicaoTrabalho", "\"total\"")) },
        { "condicaoTrabalho numerica", Corpo(("condicaoTrabalho", "2")) },
        { "sem servicosExecutados", Corpo(("servicosExecutados", null)) },
        { "servicos vazios", Corpo(("servicosExecutados", "\"\"")) },
        { "servicos so espacos", Corpo(("servicosExecutados", "\"   \"")) },
        { "servicos com 4001 caracteres", Corpo(("servicosExecutados", Texto(new string('a', 4001)))) },
        { "servicos com NUL", Corpo(("servicosExecutados", "\"a\\u0000b\"")) },
        { "servicos numericos", Corpo(("servicosExecutados", "123")) },
        { "ocorrencias com 4001 caracteres", Corpo(("ocorrencias", Texto(new string('o', 4001)))) },
        { "ocorrencias com controle", Corpo(("ocorrencias", "\"a\\u0007b\"")) },
        { "observacoes com 2001 caracteres", Corpo(("observacoes", Texto(new string('b', 2001)))) },
        { "observacoes com NUL", Corpo(("observacoes", "\"x\\u0000\"")) },
        { "observacoes com direcao de texto", Corpo(("observacoes", "\"abc\\u202edef\"")) },
        { "equipe com funcao repetida", Corpo(("equipe", "[{\"funcao\":\"Pedreiro\",\"quantidade\":1},{\"funcao\":\"Pedreiro\",\"quantidade\":2}]")) },
        { "equipe com funcao repetida sem diferenciar caixa e espacos", Corpo(("equipe", "[{\"funcao\":\"Pedreiro\",\"quantidade\":1},{\"funcao\":\" PEDREIRO \",\"quantidade\":2}]")) },
        { "equipe com quantidade 0", Corpo(("equipe", "[{\"funcao\":\"A\",\"quantidade\":0}]")) },
        { "equipe com quantidade 1000", Corpo(("equipe", "[{\"funcao\":\"A\",\"quantidade\":1000}]")) },
        { "equipe com quantidade negativa", Corpo(("equipe", "[{\"funcao\":\"A\",\"quantidade\":-1}]")) },
        { "equipe com quantidade ausente", Corpo(("equipe", "[{\"funcao\":\"A\"}]")) },
        { "equipe com quantidade nula", Corpo(("equipe", "[{\"funcao\":\"A\",\"quantidade\":null}]")) },
        { "equipe com quantidade decimal", Corpo(("equipe", "[{\"funcao\":\"A\",\"quantidade\":1.5}]")) },
        { "equipe com quantidade em texto", Corpo(("equipe", "[{\"funcao\":\"A\",\"quantidade\":\"x\"}]")) },
        { "equipe com funcao vazia", Corpo(("equipe", "[{\"funcao\":\"\",\"quantidade\":1}]")) },
        { "equipe com funcao so espacos", Corpo(("equipe", "[{\"funcao\":\"   \",\"quantidade\":1}]")) },
        { "equipe com funcao ausente", Corpo(("equipe", "[{\"quantidade\":1}]")) },
        { "equipe com funcao de 81 caracteres", Corpo(("equipe", $"[{{\"funcao\":\"{new string('f', 81)}\",\"quantidade\":1}}]")) },
        { "equipe com funcao com controle", Corpo(("equipe", "[{\"funcao\":\"Ped\\u0007reiro\",\"quantidade\":1}]")) },
        { "equipe com funcao com quebra de linha", Corpo(("equipe", "[{\"funcao\":\"Ped\\nreiro\",\"quantidade\":1}]")) },
        { "equipe com item nulo", Corpo(("equipe", "[null]")) },
        { "equipe com 31 itens", Corpo(("equipe", Equipe(31))) },
        { "equipe como objeto", Corpo(("equipe", "{}")) },
        { "equipe como texto", Corpo(("equipe", "\"Pedreiro\"")) },
        { "json quebrado", "{ \"data\": " },
        { "corpo vazio", "" },
    };

    [Theory]
    [MemberData(nameof(CorposInvalidos))]
    public async Task Post_invalido_retorna_400_nunca_500_e_nao_grava(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Theory]
    [MemberData(nameof(CorposInvalidos))]
    public async Task Put_invalido_retorna_400_nunca_500_e_nao_altera(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Admin, c.AtorId, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Data_valida_depende_do_relogio_de_sao_paulo()
    {
        // 2026-10-21 01:00 UTC = 2026-10-20 22:00 em Sao Paulo: hoje ainda e 20/10, entao 21/10 continua futuro.
        var noite = await CriarCenarioAsync(new DateTimeOffset(2026, 10, 21, 1, 0, 0, TimeSpan.Zero));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(noite, Pedido(HttpMethod.Post, Base(noite.ObraAId), UserRole.Admin, noite.AtorId, Corpo(("data", "\"2026-10-20\"")))));
        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(noite, Pedido(HttpMethod.Post, Base(noite.ObraAId), UserRole.Admin, noite.AtorId, Corpo(("data", "\"2026-10-21\"")))));

        // 2026-10-21 03:00 UTC = 2026-10-21 00:00 em Sao Paulo: o dia 21 ja e hoje; o 22 ainda e futuro.
        var virada = await CriarCenarioAsync(new DateTimeOffset(2026, 10, 21, 3, 0, 0, TimeSpan.Zero));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(virada, Pedido(HttpMethod.Post, Base(virada.ObraAId), UserRole.Admin, virada.AtorId, Corpo(("data", "\"2026-10-21\"")))));
        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(virada, Pedido(HttpMethod.Post, Base(virada.ObraAId), UserRole.Admin, virada.AtorId, Corpo(("data", "\"2026-10-22\"")))));

        // 2026-10-20 02:00 UTC = 2026-10-19 23:00 em Sao Paulo: hoje e 19/10; o dia 20 (ja "hoje" em UTC) ainda e futuro.
        var madrugada = await CriarCenarioAsync(new DateTimeOffset(2026, 10, 20, 2, 0, 0, TimeSpan.Zero));
        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(madrugada, Pedido(HttpMethod.Post, Base(madrugada.ObraAId), UserRole.Admin, madrugada.AtorId, Corpo(("data", "\"2026-10-20\"")))));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(madrugada, Pedido(HttpMethod.Post, Base(madrugada.ObraAId), UserRole.Admin, madrugada.AtorId, Corpo(("data", "\"2026-10-19\"")))));
    }

    [Fact]
    public async Task Post_e_put_com_token_de_usuario_inexistente_retornam_401_e_nao_gravam()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, Guid.NewGuid(), Corpo())));
        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Master, Guid.NewGuid(), Corpo())));
        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.R17Id}", UserRole.Admin, Guid.NewGuid())));

        AssertNadaMudou(c);
    }

    // ---------- Duplicata (409) ----------

    [Fact]
    public async Task Post_com_data_ja_usada_na_obra_retorna_409_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-15\""))));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.DoesNotContain("Concretagem", await response.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Post_com_a_data_de_um_rdo_de_outra_obra_nao_e_duplicata()
    {
        var c = await CriarCenarioAsync();

        // A obra A ja tem o dia 16; a B nao: criar o dia 16 na B funciona (a unicidade e por obra e data).
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraBId), UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-16\"")))));
        // O dia 19 e livre nas duas: criar na A funciona e repetir na mesma obra e 409.
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, Corpo())));
        Assert.Equal(HttpStatusCode.Conflict, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, Corpo())));
    }

    [Fact]
    public async Task Post_duplicata_detectada_so_na_gravacao_por_corrida_retorna_409()
    {
        var c = await CriarCenarioAsync();
        c.Rdos.SimularCorrida = true; // a checagem previa diz "livre"; o UNIQUE (23505) acusa na gravacao

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-16\""))));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_mudando_a_data_para_uma_ja_usada_retorna_409_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R16Id}", UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-15\""))));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        AssertNadaMudou(c);
        Assert.Equal(new DateOnly(2026, 10, 16), c.Rdos.Rdos.Single(r => r.Id == c.R16Id).Data);
    }

    [Fact]
    public async Task Put_duplicata_detectada_so_na_gravacao_por_corrida_retorna_409()
    {
        var c = await CriarCenarioAsync();
        c.Rdos.SimularCorrida = true;

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R16Id}", UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-15\""))));

        Assert.Equal(HttpStatusCode.Conflict, status);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_mantendo_a_propria_data_nao_e_duplicata()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-15\""))));

        Assert.Equal(HttpStatusCode.OK, status);
    }

    [Fact]
    public async Task Put_mudando_a_data_para_uma_livre_move_o_rdo_e_libera_a_data_antiga()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-19\"")))));

        Assert.Equal(new DateOnly(2026, 10, 19), c.Rdos.Rdos.Single(r => r.Id == c.R15Id).Data);
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-15\"")))));
    }

    [Fact]
    public async Task Duplicata_a_validacao_vem_antes_do_409()
    {
        var c = await CriarCenarioAsync();

        // Data ocupada, mas com corpo invalido: 400 (corpo) antes de 409 (estado).
        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-15\""), ("climaManha", "\"neve\""))));

        Assert.Equal(HttpStatusCode.BadRequest, status);
        AssertNadaMudou(c);
    }

    // ---------- Listar: paginacao, ordem, periodo ----------

    [Fact]
    public async Task Get_lista_traz_o_envelope_paginado_com_a_data_mais_nova_primeiro()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId), UserRole.Master, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = await LerJsonAsync(response);
        Assert.Equal(4, json.RootElement.GetProperty("totalItems").GetInt32());
        Assert.Equal(0, json.RootElement.GetProperty("pageIndex").GetInt32());
        Assert.Equal(20, json.RootElement.GetProperty("pageSize").GetInt32());
        Assert.Equal(
            ["2026-10-18", "2026-10-17", "2026-10-16", "2026-10-15"],
            json.RootElement.GetProperty("items").EnumerateArray().Select(e => e.GetProperty("data").GetString()).ToList());
    }

    [Fact]
    public async Task Get_lista_item_resumo_tem_so_os_campos_do_contrato()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId), UserRole.Admin, c.AtorId));
        using var json = await LerJsonAsync(response);
        var itens = json.RootElement.GetProperty("items").EnumerateArray().ToList();

        var dia15 = itens.Single(e => e.GetProperty("id").GetGuid() == c.R15Id);
        Assert.Equal("2026-10-15", dia15.GetProperty("data").GetString());
        Assert.Equal("Sol", dia15.GetProperty("climaManha").GetString());
        Assert.Equal("Nublado", dia15.GetProperty("climaTarde").GetString());
        Assert.Equal("Normal", dia15.GetProperty("condicaoTrabalho").GetString());
        Assert.Equal(6, dia15.GetProperty("totalPessoas").GetInt32());
        Assert.Equal("Concretagem da laje", dia15.GetProperty("servicosExecutados").GetString());
        Assert.False(dia15.GetProperty("temOcorrencias").GetBoolean());

        var dia16 = itens.Single(e => e.GetProperty("id").GetGuid() == c.R16Id);
        Assert.True(dia16.GetProperty("temOcorrencias").GetBoolean());
        Assert.Equal(0, dia16.GetProperty("totalPessoas").GetInt32());
        Assert.Equal("ChuvaForte", dia16.GetProperty("climaTarde").GetString());
        Assert.Equal("Paralisado", dia16.GetProperty("condicaoTrabalho").GetString());

        // O resumo nao carrega equipe, ocorrencias nem observacoes (so o detalhe).
        foreach (var item in itens)
        {
            foreach (var proibido in new[] { "equipe", "ocorrencias", "observacoes", "obraId", "criadoPor" })
            {
                Assert.False(item.TryGetProperty(proibido, out _), $"o resumo nao deveria ter '{proibido}'");
            }
        }

        Assert.DoesNotContain("Alagamento", await ReleituraAsync(c), StringComparison.Ordinal);
    }

    private static async Task<string> ReleituraAsync(Cenario c)
    {
        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId), UserRole.Admin, c.AtorId));
        return await response.Content.ReadAsStringAsync();
    }

    [Fact]
    public async Task Get_lista_trunca_o_servico_em_200_caracteres_no_total_com_reticencias()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId), UserRole.Admin, c.AtorId));
        using var json = await LerJsonAsync(response);
        var dia17 = json.RootElement.GetProperty("items").EnumerateArray().Single(e => e.GetProperty("id").GetGuid() == c.R17Id);

        var resumo = dia17.GetProperty("servicosExecutados").GetString()!;
        Assert.Equal(200, resumo.Length);
        Assert.EndsWith("…", resumo, StringComparison.Ordinal);
        Assert.StartsWith(new string('s', 199), resumo, StringComparison.Ordinal);

        // O detalhe devolve o texto inteiro.
        using var detalhe = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.R17Id}", UserRole.Admin, c.AtorId));
        using var jsonDetalhe = await LerJsonAsync(detalhe);
        Assert.Equal(new string('s', 250), jsonDetalhe.RootElement.GetProperty("servicosExecutados").GetString());
    }

    [Fact]
    public async Task Get_lista_paginada_respeita_pageIndex_e_pageSize()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(["2026-10-18", "2026-10-17"], await DatasAsync(c, c.ObraAId, "?pageIndex=0&pageSize=2"));
        Assert.Equal(["2026-10-16", "2026-10-15"], await DatasAsync(c, c.ObraAId, "?pageIndex=1&pageSize=2"));
        Assert.Empty(await DatasAsync(c, c.ObraAId, "?pageIndex=2&pageSize=2"));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId) + "?pageIndex=1&pageSize=2", UserRole.Admin, c.AtorId));
        using var json = await LerJsonAsync(response);
        Assert.Equal(4, json.RootElement.GetProperty("totalItems").GetInt32());
        Assert.Equal(1, json.RootElement.GetProperty("pageIndex").GetInt32());
        Assert.Equal(2, json.RootElement.GetProperty("pageSize").GetInt32());
    }

    [Fact]
    public async Task Get_lista_pagina_a_pagina_nao_repete_nem_perde_registro()
    {
        var c = await CriarCenarioAsync();
        var vistos = new List<string?>();

        for (var pagina = 0; pagina < 4; pagina++)
        {
            vistos.AddRange(await DatasAsync(c, c.ObraAId, $"?pageIndex={pagina}&pageSize=1"));
        }

        Assert.Equal(["2026-10-18", "2026-10-17", "2026-10-16", "2026-10-15"], vistos);
    }

    [Theory]
    [InlineData("?pageSize=1", 1)]
    [InlineData("?pageSize=100", 4)]
    [InlineData("?pageIndex=0", 4)]
    [InlineData("?pageIndex=&pageSize=", 4)]
    public async Task Get_lista_aceita_os_limites_de_paginacao(string query, int esperados)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(esperados, (await DatasAsync(c, c.ObraAId, query)).Count);
    }

    [Theory]
    [InlineData("?pageSize=0")]
    [InlineData("?pageSize=101")]
    [InlineData("?pageSize=-5")]
    [InlineData("?pageIndex=-1")]
    [InlineData("?pageSize=abc")]
    [InlineData("?pageIndex=1.5")]
    [InlineData("?pageSize=2147483648")]
    [InlineData("?dataInicio=2026-13-01")]
    [InlineData("?dataInicio=15/10/2026")]
    [InlineData("?dataFim=ontem")]
    [InlineData("?dataInicio=1999-12-31")]
    [InlineData("?dataFim=2101-01-01")]
    [InlineData("?dataInicio=2026-10-10&dataFim=2026-10-01")]
    public async Task Get_com_parametros_invalidos_retorna_400_so_depois_do_acesso(string query)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraAId) + query, UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(Guid.NewGuid()) + query, UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraAId) + query, UserRole.Client, c.ClienteId)));
    }

    [Theory]
    [InlineData("?dataInicio=2026-10-16&dataFim=2026-10-17", "2026-10-17,2026-10-16")]
    [InlineData("?dataInicio=2026-10-17", "2026-10-18,2026-10-17")]
    [InlineData("?dataFim=2026-10-15", "2026-10-15")]
    [InlineData("?dataInicio=2026-10-16&dataFim=2026-10-16", "2026-10-16")]
    [InlineData("?dataInicio=2026-10-19", "")]
    [InlineData("?dataInicio=&dataFim=", "2026-10-18,2026-10-17,2026-10-16,2026-10-15")]
    [InlineData("?dataInicio=2026-10-15&dataFim=2026-10-18&pageSize=2&pageIndex=1", "2026-10-16,2026-10-15")]
    public async Task Get_filtra_por_periodo_inclusivo(string query, string esperadas)
    {
        var c = await CriarCenarioAsync();

        var datas = await DatasAsync(c, c.ObraAId, query);

        var esperado = esperadas.Length == 0 ? new List<string>() : esperadas.Split(',').ToList();
        Assert.Equal(esperado, datas);
    }

    [Fact]
    public async Task Get_filtro_de_periodo_informa_o_total_do_filtro()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId) + "?dataInicio=2026-10-16&pageSize=1", UserRole.Admin, c.AtorId));
        using var json = await LerJsonAsync(response);

        Assert.Equal(3, json.RootElement.GetProperty("totalItems").GetInt32());
        Assert.Single(json.RootElement.GetProperty("items").EnumerateArray());
    }

    // ---------- Detalhe ----------

    [Fact]
    public async Task Get_por_id_retorna_200_com_o_registro_completo()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.R16Id}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = await LerJsonAsync(response);
        var raiz = json.RootElement;
        Assert.Equal(c.R16Id, raiz.GetProperty("id").GetGuid());
        Assert.Equal(c.ObraAId, raiz.GetProperty("obraId").GetGuid());
        Assert.Equal("2026-10-16", raiz.GetProperty("data").GetString());
        Assert.Equal("Chuva", raiz.GetProperty("climaManha").GetString());
        Assert.Equal("ChuvaForte", raiz.GetProperty("climaTarde").GetString());
        Assert.Equal("Paralisado", raiz.GetProperty("condicaoTrabalho").GetString());
        Assert.Empty(raiz.GetProperty("equipe").EnumerateArray());
        Assert.Equal(0, raiz.GetProperty("totalPessoas").GetInt32());
        Assert.Equal("Chuva forte, obra parada", raiz.GetProperty("servicosExecutados").GetString());
        Assert.Equal("Alagamento no subsolo", raiz.GetProperty("ocorrencias").GetString());
        Assert.Equal("Avisar o cliente", raiz.GetProperty("observacoes").GetString());
        Assert.Equal(JsonValueKind.Null, raiz.GetProperty("criadoPor").ValueKind);
        Assert.True(raiz.TryGetProperty("createdAt", out _));
        Assert.True(raiz.TryGetProperty("updatedAt", out _));
    }

    [Fact]
    public async Task Get_por_id_traz_o_nome_do_autor_e_a_soma_da_equipe()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Admin, c.AtorId));
        using var json = await LerJsonAsync(response);

        Assert.Equal("Eng. Ator", json.RootElement.GetProperty("criadoPor").GetString());
        Assert.Equal(6, json.RootElement.GetProperty("totalPessoas").GetInt32());
        var equipe = json.RootElement.GetProperty("equipe").EnumerateArray().ToList();
        Assert.Equal(["Pedreiro", "Servente"], equipe.Select(e => e.GetProperty("funcao").GetString()).ToList());
        Assert.Equal([4, 2], equipe.Select(e => e.GetProperty("quantidade").GetInt32()).ToList());
    }

    [Fact]
    public async Task Get_por_id_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId)));
    }

    // ---------- Atualizar (substituicao completa) ----------

    [Fact]
    public async Task Put_substitui_os_campos_preserva_o_autor_e_audita_so_os_nomes_dos_campos()
    {
        var c = await CriarCenarioAsync();
        var corpo = Corpo(
            ("data", "\"2026-10-15\""),
            ("climaManha", "\"chuva\""),
            ("equipe", "[{\"funcao\":\"Pedreiro\",\"quantidade\":4},{\"funcao\":\"Servente\",\"quantidade\":2}]"),
            ("servicosExecutados", Texto("  Texto novo sigiloso  ")));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Master, c.OutroAtorId, corpo));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = await LerJsonAsync(response);
        Assert.Equal(c.R15Id, json.RootElement.GetProperty("id").GetGuid());
        Assert.Equal("Chuva", json.RootElement.GetProperty("climaManha").GetString());
        Assert.Equal("Texto novo sigiloso", json.RootElement.GetProperty("servicosExecutados").GetString());
        Assert.Equal("Eng. Ator", json.RootElement.GetProperty("criadoPor").GetString());
        Assert.Equal(6, json.RootElement.GetProperty("totalPessoas").GetInt32());

        Assert.Equal(5, c.Rdos.Rdos.Count);
        var gravado = c.Rdos.Rdos.Single(r => r.Id == c.R15Id);
        Assert.Equal(c.ObraAId, gravado.ObraId);
        Assert.Equal(c.AtorId, gravado.CreatedByUserId);
        Assert.Equal(Rdo.ClimaChuva, gravado.ClimaManha);

        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("rdo_atualizado", log.Acao);
        Assert.Equal("rdo", log.Entidade);
        Assert.Equal(c.R15Id, log.EntidadeId);
        Assert.Equal(c.OutroAtorId, log.UserId);
        using var detalhes = JsonDocument.Parse(log.Detalhes!);
        Assert.Equal(
            ["climaManha", "servicosExecutados"],
            detalhes.RootElement.GetProperty("campos").EnumerateArray().Select(e => e.GetString()).ToList());
        Assert.DoesNotContain("sigiloso", log.Detalhes, StringComparison.OrdinalIgnoreCase);

        // As outras linhas nao foram tocadas.
        Assert.Equal("Segredo da obra B", c.Rdos.Rdos.Single(r => r.Id == c.RbId).ServicosExecutados);
        Assert.Equal("Chuva forte, obra parada", c.Rdos.Rdos.Single(r => r.Id == c.R16Id).ServicosExecutados);
    }

    [Fact]
    public async Task Put_sem_nenhuma_mudanca_audita_lista_de_campos_vazia()
    {
        var c = await CriarCenarioAsync();
        var corpo = Corpo(
            ("data", "\"2026-10-15\""),
            ("equipe", "[{\"funcao\":\"Pedreiro\",\"quantidade\":4},{\"funcao\":\"Servente\",\"quantidade\":2}]"),
            ("servicosExecutados", Texto("Concretagem da laje")));

        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Admin, c.AtorId, corpo)));

        using var detalhes = JsonDocument.Parse(Assert.Single(c.Logs.Logs).Detalhes!);
        Assert.Empty(detalhes.RootElement.GetProperty("campos").EnumerateArray());
    }

    [Fact]
    public async Task Put_sem_equipe_ocorrencias_e_observacoes_limpa_os_tres_campos()
    {
        var c = await CriarCenarioAsync();
        var corpo = Corpo(("data", "\"2026-10-16\""), ("equipe", null));

        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R16Id}", UserRole.Admin, c.AtorId, corpo)));

        var gravado = c.Rdos.Rdos.Single(r => r.Id == c.R16Id);
        Assert.Empty(gravado.Equipe);
        Assert.Null(gravado.Ocorrencias);
        Assert.Null(gravado.Observacoes);
        using var detalhes = JsonDocument.Parse(Assert.Single(c.Logs.Logs).Detalhes!);
        var campos = detalhes.RootElement.GetProperty("campos").EnumerateArray().Select(e => e.GetString()).ToList();
        Assert.Contains("ocorrencias", campos);
        Assert.Contains("observacoes", campos);
        Assert.Contains("climaManha", campos);
    }

    [Fact]
    public async Task Put_inexistente_retorna_404_mesmo_com_corpo_invalido()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, Corpo())));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, Corpo(("climaManha", "\"neve\"")))));

        AssertNadaMudou(c);
    }

    // ---------- Remover ----------

    [Fact]
    public async Task Delete_retorna_204_audita_e_repetir_retorna_404()
    {
        var c = await CriarCenarioAsync();
        var rota = $"{Base(c.ObraAId)}/{c.R17Id}";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));

        Assert.DoesNotContain(c.Rdos.Rdos, r => r.Id == c.R17Id);
        Assert.Equal(4, c.Rdos.Rdos.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("rdo_removido", log.Acao);
        Assert.Equal("rdo", log.Entidade);
        Assert.Equal(c.R17Id, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));
        Assert.Single(c.Logs.Logs);
    }

    [Fact]
    public async Task Delete_libera_a_data_para_um_novo_rdo()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, Corpo(("data", "\"2026-10-15\"")))));
    }

    [Fact]
    public async Task Delete_inexistente_retorna_404_e_nao_audita()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Master, c.AtorId)));

        AssertNadaMudou(c);
    }

    // ---------- Auditoria sem dado livre ----------

    [Fact]
    public async Task Auditoria_nunca_leva_valores_digitados()
    {
        var c = await CriarCenarioAsync();
        var corpo = Corpo(
            ("equipe", "[{\"funcao\":\"FuncaoSecreta\",\"quantidade\":7}]"),
            ("servicosExecutados", Texto("Servico Confidencial")),
            ("ocorrencias", Texto("Ocorrencia Reservada")),
            ("observacoes", Texto("Observacao Privada")));

        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, corpo));
        await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.R15Id}", UserRole.Admin, c.AtorId, corpo.Replace("2026-10-19", "2026-10-15", StringComparison.Ordinal)));
        await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.R16Id}", UserRole.Admin, c.AtorId));

        Assert.Equal(["rdo_criado", "rdo_atualizado", "rdo_removido"], c.Logs.Logs.Select(l => l.Acao).ToList());
        Assert.All(c.Logs.Logs, l =>
        {
            var tudo = $"{l.Acao}|{l.Entidade}|{l.Detalhes}";
            foreach (var livre in new[] { "Secreta", "Confidencial", "Reservada", "Privada", "Concretagem", "Alagamento", "Eng. Ator", "2026-10" })
            {
                Assert.DoesNotContain(livre, tudo, StringComparison.OrdinalIgnoreCase);
            }
        });
    }

    // ---------- O cliente nunca alcanca o RDO ----------

    /// <summary>Todos os tipos do RDO que o cliente nunca pode alcancar: DTOs, entidade e item de equipe.</summary>
    private static HashSet<Type> TiposDoRdo()
    {
        var tipos = typeof(RdoResponse).Assembly.GetTypes()
            .Where(t => t.Namespace == typeof(RdoResponse).Namespace)
            .ToHashSet();
        tipos.Add(typeof(Rdo));
        tipos.Add(typeof(RdoEquipeItem));
        return tipos;
    }

    [Fact]
    public void Tipos_do_cliente_nao_alcancam_nenhum_dto_do_rdo()
    {
        var proibidos = TiposDoRdo();
        Assert.Contains(typeof(RdoResponse), proibidos);
        Assert.Contains(typeof(RdoResumoResponse), proibidos);
        Assert.Contains(typeof(RdoEquipeItemResponse), proibidos);

        var raizes = typeof(RdoResponse).Assembly.GetTypes()
            .Where(t => t.Namespace is not null && t.Namespace.StartsWith("KhazObras.Application.Dtos", StringComparison.Ordinal))
            .Where(t => t.Name.EndsWith("ClienteResponse", StringComparison.Ordinal))
            .Append(typeof(KhazObras.Application.Dtos.Dashboard.DashboardClienteResponse))
            .Distinct()
            .ToList();
        Assert.NotEmpty(raizes);

        foreach (var raiz in raizes)
        {
            var visitados = new HashSet<Type>();
            Percorrer(raiz, visitados);
            Assert.Empty(visitados.Where(proibidos.Contains));
        }
    }

    [Fact]
    public void Nenhuma_rota_fora_de_AdminOrMaster_usa_o_servico_ou_declara_dto_do_rdo_e_so_as_cinco_rotas_o_usam()
    {
        var proibidos = TiposDoRdo();
        var fontes = _factory.Services.GetServices<EndpointDataSource>();
        var rotas = new List<string>();

        foreach (var endpoint in fontes.SelectMany(f => f.Endpoints).OfType<RouteEndpoint>().Distinct())
        {
            var metodo = endpoint.Metadata.GetMetadata<MethodInfo>();
            if (metodo is null)
            {
                continue;
            }

            var usaServico = metodo.GetParameters().Any(p => p.ParameterType == typeof(RdoService));
            var tiposDeclarados = endpoint.Metadata
                .GetOrderedMetadata<Microsoft.AspNetCore.Http.Metadata.IProducesResponseTypeMetadata>()
                .Select(m => m.Type)
                .OfType<Type>()
                .ToList();
            var alcancaDto = tiposDeclarados.Any(t =>
            {
                var visitados = new HashSet<Type>();
                Percorrer(t, visitados);
                return visitados.Any(proibidos.Contains);
            });

            if (usaServico || alcancaDto)
            {
                var verbos = endpoint.Metadata.GetMetadata<IHttpMethodMetadata>()?.HttpMethods ?? [];
                rotas.AddRange(verbos.Select(v => $"{v} {endpoint.RoutePattern.RawText}"));
                Assert.Contains(endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(), a => a.Policy == "AdminOrMaster");
            }
        }

        Assert.Equal(
            new[]
            {
                "DELETE /obras/{obraId:guid}/rdo/{id:guid}",
                "GET /obras/{obraId:guid}/rdo",
                "GET /obras/{obraId:guid}/rdo/{id:guid}",
                "POST /obras/{obraId:guid}/rdo",
                "PUT /obras/{obraId:guid}/rdo/{id:guid}",
            },
            rotas.Order().ToArray());
    }

    private static void Percorrer(Type tipo, HashSet<Type> visitados)
    {
        if (!visitados.Add(tipo))
        {
            return;
        }

        foreach (var propriedade in tipo.GetProperties(BindingFlags.Public | BindingFlags.Instance))
        {
            var alvos = propriedade.PropertyType.IsGenericType
                ? propriedade.PropertyType.GetGenericArguments()
                : new[] { propriedade.PropertyType };
            foreach (var alvo in alvos)
            {
                var real = Nullable.GetUnderlyingType(alvo) ?? alvo;
                if (real.Namespace is not null && real.Namespace.StartsWith("KhazObras", StringComparison.Ordinal))
                {
                    Percorrer(real, visitados);
                }
            }
        }
    }
}

/// <summary>Regras puras do RDO, sem HTTP: vocabulario, total de pessoas, resumo e interpretacao da consulta.</summary>
public sealed class RdoRegrasTests
{
    [Theory]
    [InlineData("sol", Rdo.ClimaSol)]
    [InlineData("NUBLADO", Rdo.ClimaNublado)]
    [InlineData("  chuva ", Rdo.ClimaChuva)]
    [InlineData("chuva_forte", Rdo.ClimaChuvaForte)]
    public void NormalizarClima_aceita_snake_case_aparado_e_sem_diferenciar_caixa(string texto, string esperado)
    {
        Assert.Equal(esperado, RdoRegras.NormalizarClima(texto));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("ChuvaForte")]
    [InlineData("chuva forte")]
    [InlineData("neve")]
    public void NormalizarClima_rejeita_o_que_nao_e_clima(string? texto)
    {
        Assert.Null(RdoRegras.NormalizarClima(texto));
    }

    [Theory]
    [InlineData("normal", Rdo.CondicaoNormal)]
    [InlineData("PARCIAL", Rdo.CondicaoParcial)]
    [InlineData(" paralisado ", Rdo.CondicaoParalisado)]
    public void NormalizarCondicao_aceita_snake_case_aparado_e_sem_diferenciar_caixa(string texto, string esperado)
    {
        Assert.Equal(esperado, RdoRegras.NormalizarCondicao(texto));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("total")]
    [InlineData("em_andamento")]
    public void NormalizarCondicao_rejeita_o_que_nao_e_condicao(string? texto)
    {
        Assert.Null(RdoRegras.NormalizarCondicao(texto));
    }

    [Theory]
    [InlineData(Rdo.ClimaSol, "Sol")]
    [InlineData(Rdo.ClimaNublado, "Nublado")]
    [InlineData(Rdo.ClimaChuva, "Chuva")]
    [InlineData(Rdo.ClimaChuvaForte, "ChuvaForte")]
    public void ClimaParaResposta_devolve_pascal_case(string clima, string esperado)
    {
        Assert.Equal(esperado, RdoRegras.ClimaParaResposta(clima));
    }

    [Theory]
    [InlineData(Rdo.CondicaoNormal, "Normal")]
    [InlineData(Rdo.CondicaoParcial, "Parcial")]
    [InlineData(Rdo.CondicaoParalisado, "Paralisado")]
    public void CondicaoParaResposta_devolve_pascal_case(string condicao, string esperado)
    {
        Assert.Equal(esperado, RdoRegras.CondicaoParaResposta(condicao));
    }

    [Fact]
    public void TotalPessoas_soma_as_quantidades_e_equipe_vazia_da_zero()
    {
        Assert.Equal(0, RdoRegras.TotalPessoas([]));
        Assert.Equal(1005, RdoRegras.TotalPessoas([new RdoEquipeItem("A", 999), new RdoEquipeItem("B", 1), new RdoEquipeItem("C", 5)]));
    }

    [Fact]
    public void Resumir_mantem_texto_de_ate_200_caracteres_e_corta_o_maior_em_200_com_reticencias()
    {
        Assert.Equal(new string('a', 200), RdoRegras.Resumir(new string('a', 200)));
        Assert.Equal("curto", RdoRegras.Resumir("curto"));

        var cortado = RdoRegras.Resumir(new string('a', 201));
        Assert.Equal(200, cortado.Length);
        Assert.Equal(new string('a', 199) + "…", cortado);
    }

    [Fact]
    public void Resumir_nao_parte_um_par_substituto_no_corte()
    {
        // 198 'a' + emoji (2 unidades UTF-16, posicoes 198 e 199) + 'b': cortar em 199 partiria o emoji.
        var texto = new string('a', 198) + "😀" + "b";

        var resumo = RdoRegras.Resumir(texto);

        Assert.Equal(new string('a', 198) + "…", resumo);
        Assert.DoesNotContain(resumo, c => char.IsSurrogate(c));
    }

    [Fact]
    public void TryParseConsulta_sem_parametros_usa_o_padrao()
    {
        Assert.True(RdoService.TryParseConsulta(null, null, null, null, out var consulta, out var erros));

        Assert.Empty(erros);
        Assert.Equal(new RdoConsulta(0, 20, null, null), consulta);
    }

    [Fact]
    public void TryParseConsulta_le_pagina_e_periodo()
    {
        Assert.True(RdoService.TryParseConsulta(" 2 ", "50", "2026-01-01", "2026-12-31", out var consulta, out _));

        Assert.Equal(new RdoConsulta(2, 50, new DateOnly(2026, 1, 1), new DateOnly(2026, 12, 31)), consulta);
    }

    [Theory]
    [InlineData("-1", "10", null, null, "paginacao")]
    [InlineData("0", "0", null, null, "paginacao")]
    [InlineData("0", "101", null, null, "paginacao")]
    [InlineData("x", "10", null, null, "paginacao")]
    [InlineData(null, null, "2026-02-30", null, "dataInicio")]
    [InlineData(null, null, null, "31/12/2026", "dataFim")]
    [InlineData(null, null, "2026-05-02", "2026-05-01", "dataFim")]
    public void TryParseConsulta_recusa_e_aponta_o_campo(string? pageIndex, string? pageSize, string? inicio, string? fim, string campo)
    {
        Assert.False(RdoService.TryParseConsulta(pageIndex, pageSize, inicio, fim, out _, out var erros));

        Assert.True(erros.ContainsKey(campo));
    }
}
