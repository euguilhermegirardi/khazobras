using System.Net;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.CurvaS;
using KhazObras.Application.Services;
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
/// GET /obras/{obraId}/curva-s, pipeline HTTP real com repositorios em memoria: acesso (401, 403 Client sem vazar dados,
/// 404), serie com numeros conferidos a mao, "hoje" igual ao dashboard admin, obra sem etapas (200 vazio), query ignorada,
/// isolamento por obra e ausencia de custo/margem/R$ na resposta. "Hoje" = 2026-10-20 (relogio fixo 15:00 UTC).
/// </summary>
public sealed class CurvaSTests : IClassFixture<ApiFactory>
{
    private static readonly Guid ObraId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    private static readonly Guid OutraObraId = Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
    private static readonly DateTimeOffset Agora = new(2026, 10, 20, 15, 0, 0, TimeSpan.Zero);

    private readonly ApiFactory _factory;

    public CurvaSTests(ApiFactory factory) => _factory = factory;

    private sealed class RelogioFixo : TimeProvider
    {
        private readonly DateTimeOffset _agora;

        public RelogioFixo(DateTimeOffset agora) => _agora = agora;

        public override DateTimeOffset GetUtcNow() => _agora;
    }

    private sealed record Cenario(HttpClient Client, FakeEtapaRepository Etapas, Guid ClienteId);

    private async Task<Cenario> CriarCenarioAsync()
    {
        var obras = new FakeObraRepository();
        var etapas = new FakeEtapaRepository();
        var medicoes = new FakeMedicaoRepository();
        var financeiro = new FakeFinanceiroRepository();
        var admin = new FakeDashboardAdminRepository(obras, etapas, medicoes, financeiro);
        var vinculos = new FakeUserObraRepository();
        var clienteId = Guid.NewGuid();

        await vinculos.LinkAsync(clienteId, ObraId);

        foreach (var (id, nome) in new[] { (ObraId, "Residencial Aurora"), (OutraObraId, "Edificio Horizonte") })
        {
            await obras.CreateAsync(new Obra
            {
                Id = id,
                Nome = nome,
                ValorContratado = 100_000m,
                DataInicio = new DateOnly(2026, 1, 10),
                DataPrevisaoTermino = new DateOnly(2026, 12, 31),
                Status = ObraStatus.EmAndamento,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            });
        }

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IEtapaRepository>(etapas);
                services.AddSingleton<IDashboardAdminRepository>(admin);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<ILogAuditoriaRepository>(new FakeLogAuditoriaRepository());
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<TimeProvider>(new RelogioFixo(Agora));
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, etapas, clienteId);
    }

    private static async Task SemearEtapaAsync(
        Cenario c, string nome, int ordem, decimal concluido, decimal peso, Guid? obraId = null,
        DateOnly? inicio = null, DateOnly? fim = null, DateOnly? inicioReal = null, DateOnly? fimReal = null) =>
        await c.Etapas.CreateAsync(new Etapa
        {
            Id = Guid.NewGuid(),
            ObraId = obraId ?? ObraId,
            Nome = nome,
            Ordem = ordem,
            PercentualConcluido = concluido,
            PercentualPeso = peso,
            Status = "em_andamento",
            DataInicioPrevista = inicio,
            DataFimPrevista = fim,
            DataInicioReal = inicioReal,
            DataFimReal = fimReal,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

    /// <summary>
    /// Cenario (conferido a mao). Fundacao (peso 40, 100%): previsto 01/02 a 15/03 (42 dias), real 03/02 a 20/03 (45 dias).
    /// Estrutura (peso 60, 50%): previsto 18/10 a 30/10 (12 dias), inicio real 01/10. Hoje = 20/10.
    /// Pontos: 01/02, 01/03 ... 01/10, 20/10 (hoje), 01/11. Planejado em hoje = 40 + 60 x 2/12 = 50,0; real = 40 + 60 x 50% = 70,0.
    /// </summary>
    private static async Task SemearCenarioAsync(Cenario c)
    {
        await SemearEtapaAsync(c, "Fundacao", 1, 100m, 40m,
            inicio: new DateOnly(2026, 2, 1), fim: new DateOnly(2026, 3, 15),
            inicioReal: new DateOnly(2026, 2, 3), fimReal: new DateOnly(2026, 3, 20));
        await SemearEtapaAsync(c, "Estrutura", 2, 50m, 60m,
            inicio: new DateOnly(2026, 10, 18), fim: new DateOnly(2026, 10, 30), inicioReal: new DateOnly(2026, 10, 1));
        // De outra obra: nao pode mexer no intervalo nem nos valores.
        await SemearEtapaAsync(c, "Alheia", 1, 10m, 10m, obraId: OutraObraId,
            inicio: new DateOnly(2020, 1, 1), fim: new DateOnly(2020, 6, 1));
    }

    private static async Task<HttpResponseMessage> GetAsync(HttpClient client, string url, UserRole? role, Guid? userId = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, url);
        if (role is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value, userId));
        }

        return await client.SendAsync(request);
    }

    private static Task<HttpResponseMessage> GetCurvaAsync(Cenario c, UserRole? role, Guid? obraId = null, string query = "") =>
        GetAsync(c.Client, $"/obras/{obraId ?? ObraId}/curva-s{query}", role);

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static string[] Chaves(JsonElement elemento) =>
        elemento.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal).ToArray();

    private static decimal?[] Decimais(JsonElement pontos, string campo) =>
        pontos.EnumerateArray()
            .Select(p => p.GetProperty(campo).ValueKind == JsonValueKind.Null ? (decimal?)null : p.GetProperty(campo).GetDecimal())
            .ToArray();

    // ===== Acesso =====

    [Fact]
    public async Task Sem_token_recebe_401_sem_corpo()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetCurvaAsync(c, null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(string.Empty, await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Cliente_da_propria_obra_recebe_403_sem_vazar_dados()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetAsync(c.Client, $"/obras/{ObraId}/curva-s", UserRole.Client, c.ClienteId);
        var texto = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.DoesNotContain("Residencial Aurora", texto);
        Assert.DoesNotContain("Fundacao", texto);
        Assert.DoesNotContain("pontos", texto);
    }

    [Fact]
    public async Task Cliente_de_obra_alheia_ou_inexistente_recebe_403()
    {
        var c = await CriarCenarioAsync();

        using var alheia = await GetAsync(c.Client, $"/obras/{OutraObraId}/curva-s", UserRole.Client, c.ClienteId);
        using var inexistente = await GetAsync(c.Client, $"/obras/{Guid.NewGuid()}/curva-s", UserRole.Client, c.ClienteId);

        Assert.Equal(HttpStatusCode.Forbidden, alheia.StatusCode);
        Assert.DoesNotContain("Edificio Horizonte", await alheia.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Forbidden, inexistente.StatusCode);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Obra_inexistente_retorna_404_para_admin_e_master(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetCurvaAsync(c, role, Guid.NewGuid());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Admin_e_master_recebem_200(UserRole role)
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetCurvaAsync(c, role);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ===== Conteudo =====

    [Fact]
    public async Task Cenario_devolve_serie_mensal_com_ponto_de_hoje_e_real_nulo_depois_dele()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetCurvaAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            new[]
            {
                "avancoPlanejado", "avancoReal", "avisos", "desvioPontos", "etapasSemDatas", "formulasProvisorias", "hoje",
                "obraId", "pontos", "rotuloFormulas", "truncado"
            },
            Chaves(json));
        Assert.Equal(ObraId, json.GetProperty("obraId").GetGuid());
        Assert.Equal("2026-10-20", json.GetProperty("hoje").GetString());
        Assert.Equal(50.0m, json.GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(70.0m, json.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(20.0m, json.GetProperty("desvioPontos").GetDecimal());
        Assert.Equal(0, json.GetProperty("etapasSemDatas").GetInt32());
        Assert.Equal(0, json.GetProperty("avisos").GetArrayLength());
        Assert.True(json.GetProperty("formulasProvisorias").GetBoolean());
        Assert.False(string.IsNullOrWhiteSpace(json.GetProperty("rotuloFormulas").GetString()));
        Assert.False(json.GetProperty("truncado").GetBoolean());

        var pontos = json.GetProperty("pontos");
        Assert.Equal(new[] { "data", "planejado", "real" }, Chaves(pontos[0]));
        Assert.Equal(
            new[]
            {
                "2026-02-01", "2026-03-01", "2026-04-01", "2026-05-01", "2026-06-01", "2026-07-01", "2026-08-01",
                "2026-09-01", "2026-10-01", "2026-10-20", "2026-11-01"
            },
            pontos.EnumerateArray().Select(p => p.GetProperty("data").GetString()).ToArray());
        Assert.Equal(
            new decimal?[] { 0m, 26.7m, 40m, 40m, 40m, 40m, 40m, 40m, 40m, 50.0m, 100m },
            Decimais(pontos, "planejado"));
        Assert.Equal(
            new decimal?[] { 0m, 23.1m, 40m, 40m, 40m, 40m, 40m, 40m, 40m, 70.0m, null },
            Decimais(pontos, "real"));
    }

    [Fact]
    public async Task Ponto_de_hoje_bate_com_avancoReal_e_avancoPlanejado_do_dashboard_admin()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);
        // Etapa sem datas, com avanco: entra no real do dashboard e tem de entrar no real da curva.
        await SemearEtapaAsync(c, "Sem datas", 3, 20m, 25m);

        using var curva = await GetCurvaAsync(c, UserRole.Admin);
        using var dashboard = await GetAsync(c.Client, $"/obras/{ObraId}/dashboard-admin", UserRole.Admin);
        var jsonCurva = await JsonAsync(curva);
        var indicadores = (await JsonAsync(dashboard)).GetProperty("indicadores");

        Assert.Equal(HttpStatusCode.OK, curva.StatusCode);
        Assert.Equal(indicadores.GetProperty("avancoReal").GetDecimal(), jsonCurva.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(indicadores.GetProperty("avancoPlanejado").GetDecimal(), jsonCurva.GetProperty("avancoPlanejado").GetDecimal());

        var emHoje = jsonCurva.GetProperty("pontos").EnumerateArray()
            .Single(p => p.GetProperty("data").GetString() == "2026-10-20");
        Assert.Equal(jsonCurva.GetProperty("avancoReal").GetDecimal(), emHoje.GetProperty("real").GetDecimal());
        Assert.Equal(jsonCurva.GetProperty("avancoPlanejado").GetDecimal(), emHoje.GetProperty("planejado").GetDecimal());
        // Dashboard e curva contam a mesma etapa sem datas.
        Assert.Equal(1, jsonCurva.GetProperty("etapasSemDatas").GetInt32());
        Assert.Equal(indicadores.GetProperty("etapasSemDatas").GetInt32(), jsonCurva.GetProperty("etapasSemDatas").GetInt32());
        Assert.True(jsonCurva.GetProperty("avisos").GetArrayLength() >= 1);
    }

    [Fact]
    public async Task Obra_sem_etapas_devolve_200_com_pontos_vazios_e_avancos_nulos()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetCurvaAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(0, json.GetProperty("pontos").GetArrayLength());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("avancoReal").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("avancoPlanejado").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("desvioPontos").ValueKind);
        Assert.Equal(1, json.GetProperty("avisos").GetArrayLength());
        Assert.False(json.GetProperty("truncado").GetBoolean());
    }

    [Fact]
    public async Task Etapas_de_outra_obra_nao_entram_na_curva()
    {
        var c = await CriarCenarioAsync();
        await SemearEtapaAsync(c, "Alheia", 1, 90m, 10m, obraId: OutraObraId,
            inicio: new DateOnly(2020, 1, 1), fim: new DateOnly(2020, 6, 1));

        using var response = await GetCurvaAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(0, json.GetProperty("pontos").GetArrayLength());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("avancoReal").ValueKind);
    }

    [Fact]
    public async Task Parametros_de_query_sao_ignorados_na_versao_1_0_0()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var sem = await GetCurvaAsync(c, UserRole.Admin);
        using var com = await GetCurvaAsync(c, UserRole.Admin, query: "?granularidade=semanal&limite=5");

        Assert.Equal(HttpStatusCode.OK, com.StatusCode);
        Assert.Equal(await sem.Content.ReadAsStringAsync(), await com.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Resposta_nao_tem_custo_margem_nem_valores_em_reais()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetCurvaAsync(c, UserRole.Master);
        var texto = (await response.Content.ReadAsStringAsync()).ToLowerInvariant();

        foreach (var proibido in new[] { "custo", "margem", "spi", "cpi", "agregado", "valor", "r$", "100000" })
        {
            Assert.DoesNotContain(proibido, texto);
        }
    }

    // ===== Rota: so Admin/Master =====

    [Fact]
    public void Somente_a_rota_de_curva_s_declara_o_dto_e_exige_AdminOrMaster()
    {
        var fontes = _factory.Services.GetServices<EndpointDataSource>();
        var rotas = new List<string>();

        foreach (var endpoint in fontes.SelectMany(f => f.Endpoints).OfType<RouteEndpoint>().Distinct())
        {
            var metodo = endpoint.Metadata.GetMetadata<MethodInfo>();
            if (metodo is null)
            {
                continue;
            }

            var usaServico = metodo.GetParameters().Any(p => p.ParameterType == typeof(CurvaSService));
            var declaraDto = endpoint.Metadata
                .GetOrderedMetadata<Microsoft.AspNetCore.Http.Metadata.IProducesResponseTypeMetadata>()
                .Any(m => m.Type == typeof(CurvaSResponse));

            if (usaServico || declaraDto)
            {
                rotas.Add(endpoint.RoutePattern.RawText!);
                Assert.Contains(endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(), a => a.Policy == "AdminOrMaster");
            }
        }

        Assert.Equal(new[] { "/obras/{obraId:guid}/curva-s" }, rotas.ToArray());
    }

    [Fact]
    public void Tipos_do_dashboard_do_cliente_nao_alcancam_o_dto_da_curva_s()
    {
        var visitados = new HashSet<Type>();
        Percorrer(typeof(KhazObras.Application.Dtos.Dashboard.DashboardClienteResponse), visitados);

        Assert.NotEmpty(visitados);
        Assert.DoesNotContain(typeof(CurvaSResponse), visitados);
        Assert.DoesNotContain(typeof(CurvaSPontoResponse), visitados);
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
