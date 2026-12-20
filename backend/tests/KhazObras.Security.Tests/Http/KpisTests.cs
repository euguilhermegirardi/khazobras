using System.Net;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Kpis;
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
/// GET /obras/{obraId}/kpis, pipeline HTTP real com repositorios em memoria: acesso (401, 403 Client sem vazar dados, 404),
/// numeros conferidos a mao (os mesmos de KpisCalculoTests), isolamento entre obras com valores marcadores, o ponto de HOJE
/// igual ao dashboard admin, casos de borda (obra vazia, teto de 120 pontos) e a garantia de que o JSON e o DTO nunca chegam ao
/// cliente. "Hoje" = 2026-10-20 (relogio fixo 15:00 UTC).
/// </summary>
public sealed class KpisTests : IClassFixture<ApiFactory>
{
    private static readonly Guid ObraId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    private static readonly Guid OutraObraId = Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
    private static readonly DateTimeOffset Agora = new(2026, 10, 20, 15, 0, 0, TimeSpan.Zero);

    private readonly ApiFactory _factory;

    public KpisTests(ApiFactory factory) => _factory = factory;

    private sealed class RelogioFixo : TimeProvider
    {
        private readonly DateTimeOffset _agora;

        public RelogioFixo(DateTimeOffset agora) => _agora = agora;

        public override DateTimeOffset GetUtcNow() => _agora;
    }

    private sealed record Cenario(
        HttpClient Client, FakeEtapaRepository Etapas, FakeFinanceiroRepository Financeiro, Guid ClienteId);

    private async Task<Cenario> CriarCenarioAsync()
    {
        var obras = new FakeObraRepository();
        var etapas = new FakeEtapaRepository();
        var medicoes = new FakeMedicaoRepository();
        var contratos = new FakeContratoRepository(medicoes);
        var financeiro = new FakeFinanceiroRepository();
        var admin = new FakeDashboardAdminRepository(obras, etapas, medicoes, financeiro);
        var cliente = new FakeDashboardClienteRepository(obras, etapas, medicoes, contratos);
        var vinculos = new FakeUserObraRepository();
        var clienteId = Guid.NewGuid();

        await vinculos.LinkAsync(clienteId, ObraId);

        foreach (var (id, nome, valor) in new[]
                 {
                     (ObraId, "Residencial Aurora", 100_000m), (OutraObraId, "Edificio Horizonte", 555_000m)
                 })
        {
            await obras.CreateAsync(new Obra
            {
                Id = id,
                Nome = nome,
                ValorContratado = valor,
                DataInicio = new DateOnly(2026, 8, 1),
                DataPrevisaoTermino = new DateOnly(2026, 12, 1),
                Status = ObraStatus.EmAndamento,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            });
        }

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IDashboardAdminRepository>(admin);
                services.AddSingleton<IDashboardClienteRepository>(cliente);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<ILogAuditoriaRepository>(new FakeLogAuditoriaRepository());
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<TimeProvider>(new RelogioFixo(Agora));
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, etapas, financeiro, clienteId);
    }

    private static async Task SemearEtapaAsync(
        Cenario c, decimal concluido, decimal peso = 100m, Guid? obraId = null, DateOnly? inicio = null, DateOnly? fim = null) =>
        await c.Etapas.CreateAsync(new Etapa
        {
            Id = Guid.NewGuid(),
            ObraId = obraId ?? ObraId,
            Nome = "Etapa",
            Ordem = 1,
            PercentualConcluido = concluido,
            PercentualPeso = peso,
            DataInicioPrevista = inicio ?? new DateOnly(2026, 8, 1),
            DataFimPrevista = fim ?? new DateOnly(2026, 12, 1),
            DataInicioReal = inicio ?? new DateOnly(2026, 8, 1),
            Status = "em_andamento",
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

    private static async Task SemearLancamentoAsync(
        Cenario c, ItemTipo categoria, decimal valor, DateOnly mes, Guid? obraId = null) =>
        await c.Financeiro.CreateAsync(new FinanceiroLancamento
        {
            Id = Guid.NewGuid(),
            ObraId = obraId ?? ObraId,
            Categoria = categoria,
            Descricao = "Lancamento interno",
            Valor = valor,
            DataLancamento = mes.AddDays(4),
            MesCompetencia = mes,
            CreatedByUserId = Guid.NewGuid(),
            VisivelCliente = true,
            CreatedAt = DateTime.UtcNow
        });

    /// <summary>
    /// Cenario A (conferido a mao; os mesmos numeros de KpisCalculoTests). Contratado 100.000; uma etapa a 50% com previsto
    /// 01/08 a 01/12/2026. Custo 60.000: ago 20.000, set 30.000, out 10.000. A OUTRA obra recebe valores bem diferentes que
    /// nao podem aparecer.
    /// </summary>
    private static async Task SemearCenarioAsync(Cenario c)
    {
        await SemearEtapaAsync(c, 50m);
        await SemearEtapaAsync(c, 10m, 10m, OutraObraId);

        await SemearLancamentoAsync(c, ItemTipo.MaoDeObra, 20_000m, new DateOnly(2026, 8, 1));
        await SemearLancamentoAsync(c, ItemTipo.Material, 30_000m, new DateOnly(2026, 9, 1));
        await SemearLancamentoAsync(c, ItemTipo.Equipamento, 10_000m, new DateOnly(2026, 10, 1));
        await SemearLancamentoAsync(c, ItemTipo.Material, 88_888m, new DateOnly(2026, 9, 1), OutraObraId);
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

    private static Task<HttpResponseMessage> GetKpisAsync(Cenario c, UserRole? role, Guid? obraId = null, string query = "") =>
        GetAsync(c.Client, $"/obras/{obraId ?? ObraId}/kpis{query}", role);

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static string[] Chaves(JsonElement elemento) =>
        elemento.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal).ToArray();

    private static string[] Avisos(JsonElement json) =>
        json.GetProperty("avisos").EnumerateArray().Select(a => a.GetString()!).ToArray();

    private static void ColetarChaves(JsonElement elemento, List<string> chaves)
    {
        switch (elemento.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var propriedade in elemento.EnumerateObject())
                {
                    chaves.Add(propriedade.Name);
                    ColetarChaves(propriedade.Value, chaves);
                }

                break;
            case JsonValueKind.Array:
                foreach (var item in elemento.EnumerateArray())
                {
                    ColetarChaves(item, chaves);
                }

                break;
        }
    }

    // ===== Acesso =====

    [Fact]
    public async Task Sem_token_recebe_401_sem_corpo()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetKpisAsync(c, null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(string.Empty, await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Cliente_da_propria_obra_recebe_403_sem_corpo_e_sem_vazar_dados()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var propria = await GetAsync(c.Client, $"/obras/{ObraId}/kpis", UserRole.Client, c.ClienteId);
        var texto = await propria.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.Forbidden, propria.StatusCode);
        Assert.Equal(string.Empty, texto);
        Assert.DoesNotContain("Residencial Aurora", texto);
    }

    [Fact]
    public async Task Cliente_de_obra_alheia_ou_inexistente_recebe_403_sem_vazar_nome()
    {
        var c = await CriarCenarioAsync();

        using var alheia = await GetAsync(c.Client, $"/obras/{OutraObraId}/kpis", UserRole.Client, c.ClienteId);
        using var inexistente = await GetAsync(c.Client, $"/obras/{Guid.NewGuid()}/kpis", UserRole.Client, c.ClienteId);

        Assert.Equal(HttpStatusCode.Forbidden, alheia.StatusCode);
        Assert.Equal(string.Empty, await alheia.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Forbidden, inexistente.StatusCode);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Obra_inexistente_retorna_404_para_admin_e_master(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetKpisAsync(c, role, Guid.NewGuid());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Admin_e_master_recebem_200(UserRole role)
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetKpisAsync(c, role);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ===== Conteudo =====

    [Fact]
    public async Task Cenario_A_devolve_prazo_custo_e_serie_conferidos_a_mao()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetKpisAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            new[]
            {
                "avisos", "custo", "formulasProvisorias", "hoje", "limiteMeses", "obraId", "prazo", "rotuloFormulas",
                "serieMensal", "truncado"
            },
            Chaves(json));
        Assert.Equal(ObraId, json.GetProperty("obraId").GetGuid());
        Assert.Equal("2026-10-20", json.GetProperty("hoje").GetString());
        Assert.True(json.GetProperty("formulasProvisorias").GetBoolean());
        Assert.Contains("ESTIMATIVA", json.GetProperty("rotuloFormulas").GetString(), StringComparison.Ordinal);
        Assert.Equal(120, json.GetProperty("limiteMeses").GetInt32());
        Assert.False(json.GetProperty("truncado").GetBoolean());
        Assert.Equal(0, json.GetProperty("avisos").GetArrayLength());

        var prazo = json.GetProperty("prazo");
        Assert.Equal(
            new[]
            {
                "avancoPlanejado", "avancoReal", "desvioPontos", "desvioPrazoDias", "fimPrevisto", "fimProjetado",
                "inicioPrevisto", "spi"
            },
            Chaves(prazo));
        Assert.Equal(65.6m, prazo.GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(50.0m, prazo.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(0.76m, prazo.GetProperty("spi").GetDecimal());
        Assert.Equal(-15.6m, prazo.GetProperty("desvioPontos").GetDecimal());
        Assert.Equal("2026-08-01", prazo.GetProperty("inicioPrevisto").GetString());
        Assert.Equal("2026-12-01", prazo.GetProperty("fimPrevisto").GetString());
        Assert.Equal("2027-01-08", prazo.GetProperty("fimProjetado").GetString());
        Assert.Equal(38, prazo.GetProperty("desvioPrazoDias").GetInt32());

        var custo = json.GetProperty("custo");
        Assert.Equal(
            new[] { "cpi", "custoReal", "desvioCusto", "valorAgregado", "valorContratado" }, Chaves(custo));
        Assert.Equal(100_000m, custo.GetProperty("valorContratado").GetDecimal());
        Assert.Equal(50_000m, custo.GetProperty("valorAgregado").GetDecimal());
        Assert.Equal(60_000m, custo.GetProperty("custoReal").GetDecimal());
        Assert.Equal(0.83m, custo.GetProperty("cpi").GetDecimal());
        Assert.Equal(10_000m, custo.GetProperty("desvioCusto").GetDecimal());

        var serie = json.GetProperty("serieMensal");
        Assert.Equal(
            new[] { "avancoPlanejado", "avancoReal", "cpi", "custoRealAcumulado", "mes", "spi", "valorAgregado" },
            Chaves(serie[0]));
        Assert.Equal(
            new[] { "2026-08-01", "2026-09-01", "2026-10-01", "2026-10-20", "2026-11-01", "2026-12-01" },
            serie.EnumerateArray().Select(p => p.GetProperty("mes").GetString()).ToArray());
        Assert.Equal(
            new decimal?[] { 0m, 25.4m, 50m, 65.6m, 75.4m, 100m },
            serie.EnumerateArray().Select(p => p.GetProperty("avancoPlanejado").GetDecimal()).Cast<decimal?>().ToArray());
        Assert.Equal(
            new decimal?[] { 0m, 19.4m, 38.1m, 50m, null, null },
            serie.EnumerateArray().Select(p => Decimal(p, "avancoReal")).ToArray());
        Assert.Equal(
            new decimal?[] { null, 0.76m, 0.76m, 0.76m, null, null },
            serie.EnumerateArray().Select(p => Decimal(p, "spi")).ToArray());
        Assert.Equal(
            new decimal?[] { 20_000m, 50_000m, 60_000m, 60_000m, 60_000m, 60_000m },
            serie.EnumerateArray().Select(p => Decimal(p, "custoRealAcumulado")).ToArray());
        Assert.Equal(
            new decimal?[] { 0m, 19_375m, 38_125m, 50_000m, null, null },
            serie.EnumerateArray().Select(p => Decimal(p, "valorAgregado")).ToArray());
        Assert.Equal(
            new decimal?[] { 0m, 0.39m, 0.64m, 0.83m, null, null },
            serie.EnumerateArray().Select(p => Decimal(p, "cpi")).ToArray());
    }

    private static decimal? Decimal(JsonElement elemento, string campo)
    {
        var valor = elemento.GetProperty(campo);
        return valor.ValueKind == JsonValueKind.Null ? null : valor.GetDecimal();
    }

    [Fact]
    public async Task Dados_de_outra_obra_nao_entram_em_nenhum_total()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetKpisAsync(c, UserRole.Admin);
        var texto = await response.Content.ReadAsStringAsync();

        foreach (var alheio in new[] { "88888", "555000", "55500", "Edificio Horizonte" })
        {
            Assert.DoesNotContain(alheio, texto);
        }

        using var daOutra = await GetKpisAsync(c, UserRole.Admin, OutraObraId);
        var json = await JsonAsync(daOutra);
        Assert.Equal(555_000m, json.GetProperty("custo").GetProperty("valorContratado").GetDecimal());
        Assert.Equal(88_888m, json.GetProperty("custo").GetProperty("custoReal").GetDecimal());
        Assert.Equal(55_500m, json.GetProperty("custo").GetProperty("valorAgregado").GetDecimal());
        Assert.Equal(10.0m, json.GetProperty("prazo").GetProperty("avancoReal").GetDecimal());
    }

    [Fact]
    public async Task Obra_sem_etapas_nem_custo_devolve_200_com_serie_vazia_nulos_e_avisos()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetKpisAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(0, json.GetProperty("serieMensal").GetArrayLength());
        Assert.False(json.GetProperty("truncado").GetBoolean());
        var prazo = json.GetProperty("prazo");
        Assert.Equal(0m, prazo.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(0m, prazo.GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(JsonValueKind.Null, prazo.GetProperty("spi").ValueKind);
        Assert.Equal(JsonValueKind.Null, prazo.GetProperty("fimProjetado").ValueKind);
        Assert.Equal(JsonValueKind.Null, prazo.GetProperty("desvioPrazoDias").ValueKind);
        var custo = json.GetProperty("custo");
        Assert.Equal(0m, custo.GetProperty("valorAgregado").GetDecimal());
        Assert.Equal(0m, custo.GetProperty("custoReal").GetDecimal());
        Assert.Equal(JsonValueKind.Null, custo.GetProperty("cpi").ValueKind);
        Assert.Equal(0m, custo.GetProperty("desvioCusto").GetDecimal());
        Assert.Equal(3, Avisos(json).Length);
        Assert.Contains(Avisos(json), a => a.Contains("não tem etapas", StringComparison.Ordinal));
        Assert.Contains(Avisos(json), a => a.StartsWith("Avanço real é 0%", StringComparison.Ordinal));
        Assert.Contains(Avisos(json), a => a.StartsWith("Nenhum custo real", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Serie_acima_de_120_pontos_devolve_120_e_marca_truncado_com_totais_completos()
    {
        var c = await CriarCenarioAsync();
        await SemearEtapaAsync(c, 50m, inicio: new DateOnly(2010, 1, 1), fim: new DateOnly(2030, 1, 1));
        await SemearLancamentoAsync(c, ItemTipo.Material, 100m, new DateOnly(2010, 3, 1));
        await SemearLancamentoAsync(c, ItemTipo.Material, 50m, new DateOnly(2020, 11, 1));

        using var response = await GetKpisAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);
        var serie = json.GetProperty("serieMensal");

        Assert.True(json.GetProperty("truncado").GetBoolean());
        Assert.Equal(120, serie.GetArrayLength());
        Assert.Equal("2010-01-01", serie[0].GetProperty("mes").GetString());
        Assert.Equal("2019-12-01", serie[119].GetProperty("mes").GetString());
        Assert.Equal(150m, json.GetProperty("custo").GetProperty("custoReal").GetDecimal());
        Assert.Contains(Avisos(json), a => a.Contains("120", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Parametros_de_query_sao_ignorados()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var sem = await GetKpisAsync(c, UserRole.Admin);
        using var com = await GetKpisAsync(c, UserRole.Admin, query: "?obraId=" + OutraObraId + "&limite=5");

        Assert.Equal(HttpStatusCode.OK, com.StatusCode);
        Assert.Equal(await sem.Content.ReadAsStringAsync(), await com.Content.ReadAsStringAsync());
    }

    // ===== Consistencia com o dashboard admin =====

    [Fact]
    public async Task Ponto_de_hoje_e_o_topo_batem_com_o_dashboard_admin()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);
        await SemearEtapaAsync(c, 20m, 50m, inicio: new DateOnly(2026, 9, 1), fim: new DateOnly(2026, 11, 15));

        using var kpis = await GetKpisAsync(c, UserRole.Admin);
        using var dashboard = await GetAsync(c.Client, $"/obras/{ObraId}/dashboard-admin", UserRole.Admin);
        var k = await JsonAsync(kpis);
        var d = await JsonAsync(dashboard);
        var indicadores = d.GetProperty("indicadores");
        var valores = d.GetProperty("valores");

        Assert.Equal(HttpStatusCode.OK, dashboard.StatusCode);
        var prazo = k.GetProperty("prazo");
        var custo = k.GetProperty("custo");
        Assert.Equal(indicadores.GetProperty("avancoReal").GetDecimal(), prazo.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(indicadores.GetProperty("avancoPlanejado").GetDecimal(), prazo.GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(Decimal(indicadores, "spi"), Decimal(prazo, "spi"));
        Assert.Equal(Decimal(indicadores, "cpi"), Decimal(custo, "cpi"));
        Assert.Equal(valores.GetProperty("valorAgregado").GetDecimal(), custo.GetProperty("valorAgregado").GetDecimal());
        Assert.Equal(valores.GetProperty("custoReal").GetDecimal(), custo.GetProperty("custoReal").GetDecimal());
        Assert.Equal(valores.GetProperty("valorContratado").GetDecimal(), custo.GetProperty("valorContratado").GetDecimal());
        var desvioDashboard = d.GetProperty("prazo").GetProperty("desvioProjetadoDias");
        Assert.Equal(desvioDashboard.GetInt32(), prazo.GetProperty("desvioPrazoDias").GetInt32());

        // O ponto de hoje da serie e o mesmo numero do dashboard.
        var hoje = k.GetProperty("serieMensal").EnumerateArray().Single(p => p.GetProperty("mes").GetString() == "2026-10-20");
        Assert.Equal(indicadores.GetProperty("avancoReal").GetDecimal(), hoje.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(indicadores.GetProperty("avancoPlanejado").GetDecimal(), hoje.GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(Decimal(indicadores, "spi"), Decimal(hoje, "spi"));
        Assert.Equal(Decimal(indicadores, "cpi"), Decimal(hoje, "cpi"));
        Assert.Equal(valores.GetProperty("valorAgregado").GetDecimal(), hoje.GetProperty("valorAgregado").GetDecimal());
        Assert.Equal(valores.GetProperty("custoReal").GetDecimal(), hoje.GetProperty("custoRealAcumulado").GetDecimal());
    }

    // ===== Regra 7: custo nunca chega ao cliente =====

    [Fact]
    public async Task Json_do_dashboard_do_cliente_continua_sem_kpis_spi_cpi_valor_agregado_nem_custo()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetAsync(c.Client, $"/obras/{ObraId}/dashboard", UserRole.Client, c.ClienteId);
        var texto = await response.Content.ReadAsStringAsync();
        var chaves = new List<string>();
        ColetarChaves(JsonDocument.Parse(texto).RootElement, chaves);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotEmpty(chaves);
        foreach (var chave in chaves.Select(k => k.ToLowerInvariant()))
        {
            foreach (var proibido in new[] { "kpis", "spi", "cpi", "valoragregado", "desvio", "custo", "margem" })
            {
                Assert.DoesNotContain(proibido, chave);
            }
        }

        foreach (var valor in new[] { "60000", "50000", "30000", "20000" })
        {
            Assert.DoesNotContain($":{valor}", texto);
        }
    }

    [Fact]
    public void Tipos_do_cliente_nao_alcancam_o_dto_de_kpis()
    {
        var visitados = new HashSet<Type>();
        Percorrer(typeof(KhazObras.Application.Dtos.Dashboard.DashboardClienteResponse), visitados);

        Assert.NotEmpty(visitados);
        Assert.DoesNotContain(typeof(KpisResponse), visitados);
        Assert.DoesNotContain(typeof(KpisPrazoResponse), visitados);
        Assert.DoesNotContain(typeof(KpisCustoResponse), visitados);
        Assert.DoesNotContain(typeof(KpisMesResponse), visitados);
    }

    [Fact]
    public void Nenhuma_rota_fora_de_AdminOrMaster_declara_o_dto_de_kpis_e_so_a_nova_rota_o_usa()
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

            var usaServico = metodo.GetParameters().Any(p => p.ParameterType == typeof(KpisService));
            var tiposDeclarados = endpoint.Metadata
                .GetOrderedMetadata<Microsoft.AspNetCore.Http.Metadata.IProducesResponseTypeMetadata>()
                .Select(m => m.Type)
                .OfType<Type>()
                .ToList();
            var alcancaDto = tiposDeclarados.Any(t =>
            {
                var visitados = new HashSet<Type>();
                Percorrer(t, visitados);
                return visitados.Contains(typeof(KpisResponse));
            });

            if (usaServico || alcancaDto)
            {
                rotas.Add(endpoint.RoutePattern.RawText!);
                Assert.Contains(endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(), a => a.Policy == "AdminOrMaster");
            }
        }

        Assert.Equal(new[] { "/obras/{obraId:guid}/kpis" }, rotas.ToArray());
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
