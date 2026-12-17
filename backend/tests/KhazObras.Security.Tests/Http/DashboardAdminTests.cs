using System.Net;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Dashboard;
using KhazObras.Application.Services;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using KhazObras.Infrastructure.Repositories;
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
/// GET /obras/{obraId}/dashboard-admin e GET /dashboard/comparativo, pipeline HTTP real com repositorios em memoria.
/// Acesso (401, 403 Client, 404), indicadores PROVISORIOS com numeros conferidos a mao, custo por categoria, serie mensal com
/// mes vazio no meio, comparativo (ordem, filtros no repositorio, 400, truncamento) e a garantia de que CUSTO REAL E MARGEM
/// NUNCA chegam ao cliente (JSON do dashboard do cliente e rotas que usam o servico novo).
///
/// "Hoje" = 2026-10-20 (relogio fixo 15:00 UTC = 12:00 em Sao Paulo).
/// </summary>
public sealed class DashboardAdminTests : IClassFixture<ApiFactory>
{
    private static readonly Guid ObraId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    private static readonly Guid OutraObraId = Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");

    private static readonly DateTimeOffset AgoraPadrao = new(2026, 10, 20, 15, 0, 0, TimeSpan.Zero);

    private readonly ApiFactory _factory;

    public DashboardAdminTests(ApiFactory factory) => _factory = factory;

    private sealed class RelogioFixo : TimeProvider
    {
        private readonly DateTimeOffset _agora;

        public RelogioFixo(DateTimeOffset agora) => _agora = agora;

        public override DateTimeOffset GetUtcNow() => _agora;
    }

    private sealed record Cenario(
        HttpClient Client,
        FakeObraRepository Obras,
        FakeEtapaRepository Etapas,
        FakeMedicaoRepository Medicoes,
        FakeContratoRepository Contratos,
        FakeFinanceiroRepository Financeiro,
        FakeDashboardAdminRepository Admin,
        FakeDashboardClienteRepository Cliente,
        Guid ClienteId);

    private async Task<Cenario> CriarCenarioAsync(
        decimal valorContratado = 100_000m,
        DateOnly? dataPrevisao = null,
        bool semDatas = false)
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

        await obras.CreateAsync(new Obra
        {
            Id = ObraId,
            Nome = "Residencial Aurora",
            ValorContratado = valorContratado,
            DataInicio = semDatas ? null : new DateOnly(2026, 1, 10),
            DataPrevisaoTermino = semDatas ? null : dataPrevisao ?? new DateOnly(2026, 12, 31),
            Status = ObraStatus.EmAndamento,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });
        await obras.CreateAsync(new Obra
        {
            Id = OutraObraId,
            Nome = "Edificio Horizonte",
            ValorContratado = 555_000m,
            DataPrevisaoTermino = new DateOnly(2027, 6, 30),
            Status = ObraStatus.EmAndamento,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IDashboardAdminRepository>(admin);
                services.AddSingleton<IDashboardClienteRepository>(cliente);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<ILogAuditoriaRepository>(new FakeLogAuditoriaRepository());
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<TimeProvider>(new RelogioFixo(AgoraPadrao));
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, obras, etapas, medicoes, contratos, financeiro, admin, cliente, clienteId);
    }

    private static async Task SemearEtapaAsync(
        Cenario c, string nome, int ordem, decimal concluido, decimal peso, Guid? obraId = null,
        string status = "em_andamento", DateOnly? inicio = null, DateOnly? fim = null,
        DateOnly? inicioReal = null, DateOnly? fimReal = null) =>
        await c.Etapas.CreateAsync(new Etapa
        {
            Id = Guid.NewGuid(),
            ObraId = obraId ?? ObraId,
            Nome = nome,
            Ordem = ordem,
            PercentualConcluido = concluido,
            PercentualPeso = peso,
            Status = status,
            DataInicioPrevista = inicio,
            DataFimPrevista = fim,
            DataInicioReal = inicioReal,
            DataFimReal = fimReal,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

    private static int _numeroMedicao;

    private static async Task SemearMedicaoAsync(
        Cenario c, MedicaoStatus status, decimal valor, DateOnly competencia, Guid? obraId = null) =>
        await c.Medicoes.CreateAsync(new Medicao
        {
            Id = Guid.NewGuid(),
            ObraId = obraId ?? ObraId,
            Numero = Interlocked.Increment(ref _numeroMedicao),
            Competencia = competencia,
            ValorTotal = valor,
            Status = status,
            ApprovedAt = status == MedicaoStatus.PendingApproval ? null : DateTime.UtcNow,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

    private static async Task SemearLancamentoAsync(
        Cenario c, ItemTipo categoria, decimal valor, DateOnly mes, Guid? obraId = null, bool visivelCliente = false) =>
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
            VisivelCliente = visivelCliente,
            CreatedAt = DateTime.UtcNow
        });

    /// <summary>
    /// Cenario A (conferido a mao). Etapas: Fundacao peso 40, 100% (previsto fev a mar: 100% hoje); Estrutura peso 60, 50%
    /// (previsto 18/10 a 30/10: 2/12 = 16,67% hoje). Real = 70,0; planejado = (4000 + 1000)/100 = 50,0; SPI = 1,40.
    /// Medido = 30.000 + 20.000 (a de 99.999 esta pendente e nao entra) = 50.000. Custo = 25.000 + 5.000 = 30.000
    /// (jul: mao de obra 15.000 + material 10.000; out: equipamento 5.000). EV = 70.000; CPI = 2,33; margem = 20.000 (40,0%).
    /// </summary>
    private static async Task SemearCenarioAAsync(Cenario c)
    {
        await SemearEtapaAsync(c, "Fundacao", 1, 100m, 40m, status: "concluida",
            inicio: new DateOnly(2026, 2, 1), fim: new DateOnly(2026, 3, 15),
            inicioReal: new DateOnly(2026, 2, 3), fimReal: new DateOnly(2026, 3, 20));
        await SemearEtapaAsync(c, "Estrutura", 2, 50m, 60m,
            inicio: new DateOnly(2026, 10, 18), fim: new DateOnly(2026, 10, 30), inicioReal: new DateOnly(2026, 10, 1));

        await SemearMedicaoAsync(c, MedicaoStatus.Approved, 30_000m, new DateOnly(2026, 8, 1));
        await SemearMedicaoAsync(c, MedicaoStatus.InvoiceIssued, 20_000m, new DateOnly(2026, 10, 1));
        await SemearMedicaoAsync(c, MedicaoStatus.PendingApproval, 99_999m, new DateOnly(2026, 9, 1));
        await SemearMedicaoAsync(c, MedicaoStatus.Approved, 77_777m, new DateOnly(2026, 8, 1), obraId: OutraObraId);

        await SemearLancamentoAsync(c, ItemTipo.MaoDeObra, 15_000m, new DateOnly(2026, 7, 1));
        await SemearLancamentoAsync(c, ItemTipo.Material, 10_000m, new DateOnly(2026, 7, 1));
        await SemearLancamentoAsync(c, ItemTipo.Equipamento, 5_000m, new DateOnly(2026, 10, 1), visivelCliente: true);
        await SemearLancamentoAsync(c, ItemTipo.Material, 88_888m, new DateOnly(2026, 9, 1), obraId: OutraObraId);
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

    private static Task<HttpResponseMessage> GetDashboardAsync(Cenario c, UserRole? role, Guid? obraId = null) =>
        GetAsync(c.Client, $"/obras/{obraId ?? ObraId}/dashboard-admin", role);

    private static Task<HttpResponseMessage> GetComparativoAsync(Cenario c, UserRole? role, string query = "") =>
        GetAsync(c.Client, "/dashboard/comparativo" + query, role);

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static string[] Chaves(JsonElement elemento) =>
        elemento.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal).ToArray();

    // ===== Acesso: dashboard admin =====

    [Fact]
    public async Task Dashboard_admin_sem_token_recebe_401_sem_tocar_no_repositorio()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetDashboardAsync(c, null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(0, c.Admin.ChamadasObra);
    }

    [Fact]
    public async Task Dashboard_admin_cliente_da_propria_obra_recebe_403_sem_vazar_dados()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAAsync(c);

        using var response = await GetAsync(c.Client, $"/obras/{ObraId}/dashboard-admin", UserRole.Client, c.ClienteId);
        var texto = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.DoesNotContain("Residencial Aurora", texto);
        Assert.Equal(0, c.Admin.ChamadasObra);
    }

    [Fact]
    public async Task Dashboard_admin_cliente_em_obra_inexistente_tambem_recebe_403_e_nao_404()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetDashboardAsync(c, UserRole.Client, Guid.NewGuid());

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(0, c.Admin.ChamadasObra);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Dashboard_admin_obra_inexistente_retorna_404_sem_consultar_os_indicadores(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetDashboardAsync(c, role, Guid.NewGuid());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(0, c.Admin.ChamadasObra);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Dashboard_admin_admin_e_master_recebem_200_com_uma_unica_ida_ao_repositorio(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetDashboardAsync(c, role);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1, c.Admin.ChamadasObra);
    }

    // ===== Indicadores: cenario A =====

    [Fact]
    public async Task Dashboard_admin_cenario_A_calcula_valores_indicadores_e_prazo()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAAsync(c);

        using var response = await GetDashboardAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            new[]
            {
                "avisos", "custoPorCategoria", "etapas", "formulasProvisorias", "geradoEm", "indicadores", "obra", "prazo",
                "rotuloFormulas", "serieMensal", "valores"
            },
            Chaves(json));

        var obra = json.GetProperty("obra");
        Assert.Equal(ObraId, obra.GetProperty("id").GetGuid());
        Assert.Equal("Residencial Aurora", obra.GetProperty("nome").GetString());
        Assert.Equal("EmAndamento", obra.GetProperty("status").GetString());
        Assert.Equal("2026-01-10", obra.GetProperty("dataInicio").GetString());
        Assert.Equal("2026-12-31", obra.GetProperty("dataPrevisaoTermino").GetString());

        var valores = json.GetProperty("valores");
        Assert.Equal(100_000m, valores.GetProperty("valorContratado").GetDecimal());
        Assert.Equal(50_000m, valores.GetProperty("valorMedido").GetDecimal());
        Assert.Equal(50_000m, valores.GetProperty("valorAMedir").GetDecimal());
        Assert.Equal(30_000m, valores.GetProperty("custoReal").GetDecimal());
        Assert.Equal(70_000m, valores.GetProperty("valorAgregado").GetDecimal());
        Assert.Equal(20_000m, valores.GetProperty("margemReais").GetDecimal());
        Assert.Equal(40.0m, valores.GetProperty("margemPercentual").GetDecimal());

        var ind = json.GetProperty("indicadores");
        Assert.Equal(70.0m, ind.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(50.0m, ind.GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(1.40m, ind.GetProperty("spi").GetDecimal());
        Assert.Equal(2.33m, ind.GetProperty("cpi").GetDecimal());
        Assert.Equal(0, ind.GetProperty("etapasSemDatas").GetInt32());

        var prazo = json.GetProperty("prazo");
        Assert.Equal("2026-01-10", prazo.GetProperty("dataInicio").GetString());
        Assert.Equal("2026-12-31", prazo.GetProperty("dataPrevisaoTermino").GetString());
        Assert.Equal(72, prazo.GetProperty("diasRestantes").GetInt32());
        Assert.Equal(0, prazo.GetProperty("atrasoDias").GetInt32());
        // 283 dias decorridos / 0,70 = 404,29 contra 355 previstos: termina cerca de 49 dias depois.
        Assert.Equal(49, prazo.GetProperty("desvioProjetadoDias").GetInt32());

        Assert.True(json.GetProperty("formulasProvisorias").GetBoolean());
        Assert.False(string.IsNullOrWhiteSpace(json.GetProperty("rotuloFormulas").GetString()));
        Assert.Equal(0, json.GetProperty("avisos").GetArrayLength());
        Assert.Equal(AgoraPadrao, json.GetProperty("geradoEm").GetDateTimeOffset());
    }

    [Fact]
    public async Task Dashboard_admin_custo_por_categoria_traz_as_tres_categorias_presas_a_obra()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAAsync(c);

        using var response = await GetDashboardAsync(c, UserRole.Admin);
        var categorias = (await JsonAsync(response)).GetProperty("custoPorCategoria");

        Assert.Equal(3, categorias.GetArrayLength());
        Assert.Equal(
            new[] { "MaoDeObra", "Material", "Equipamento" },
            categorias.EnumerateArray().Select(x => x.GetProperty("categoria").GetString()).ToArray());
        // O lancamento de 88.888 de OUTRA obra nao entra no material.
        Assert.Equal(
            new[] { 15_000m, 10_000m, 5_000m },
            categorias.EnumerateArray().Select(x => x.GetProperty("valor").GetDecimal()).ToArray());
    }

    [Fact]
    public async Task Dashboard_admin_serie_mensal_preenche_o_mes_vazio_no_meio_em_ordem()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAAsync(c);

        using var response = await GetDashboardAsync(c, UserRole.Admin);
        var serie = (await JsonAsync(response)).GetProperty("serieMensal");

        Assert.Equal(
            new[] { "2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01" },
            serie.EnumerateArray().Select(p => p.GetProperty("competencia").GetString()).ToArray());
        Assert.Equal(
            new[] { 25_000m, 0m, 0m, 5_000m },
            serie.EnumerateArray().Select(p => p.GetProperty("custoReal").GetDecimal()).ToArray());
        // Setembro: so a medicao pendente (99.999), que nao conta; o mes sai com 0 e os acumulados parados.
        Assert.Equal(
            new[] { 0m, 30_000m, 0m, 20_000m },
            serie.EnumerateArray().Select(p => p.GetProperty("valorMedido").GetDecimal()).ToArray());
        Assert.Equal(
            new[] { 25_000m, 25_000m, 25_000m, 30_000m },
            serie.EnumerateArray().Select(p => p.GetProperty("custoRealAcumulado").GetDecimal()).ToArray());
        Assert.Equal(
            new[] { 0m, 30_000m, 30_000m, 50_000m },
            serie.EnumerateArray().Select(p => p.GetProperty("valorMedidoAcumulado").GetDecimal()).ToArray());
    }

    [Fact]
    public async Task Dashboard_admin_etapas_trazem_previsto_x_real_peso_e_atrasada()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAAsync(c);
        // Fim previsto em 10/10 e so 30%: atrasada. Ordem 3 para vir por ultimo.
        await SemearEtapaAsync(c, "Acabamento", 3, 30m, 0m, inicio: new DateOnly(2026, 9, 1), fim: new DateOnly(2026, 10, 10));
        // Outra obra nao entra.
        await SemearEtapaAsync(c, "Alheia", 1, 10m, 10m, obraId: OutraObraId);

        using var response = await GetDashboardAsync(c, UserRole.Admin);
        var etapas = (await JsonAsync(response)).GetProperty("etapas");

        Assert.Equal(3, etapas.GetArrayLength());
        Assert.Equal(
            new[] { "Fundacao", "Estrutura", "Acabamento" },
            etapas.EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToArray());
        Assert.Equal(
            new[]
            {
                "atrasada", "dataFimPrevista", "dataFimReal", "dataInicioPrevista", "dataInicioReal", "etapaId", "nome", "ordem",
                "percentualConcluido", "percentualPlanejado", "peso", "status"
            },
            Chaves(etapas[0]));

        var fundacao = etapas[0];
        Assert.Equal(40m, fundacao.GetProperty("peso").GetDecimal());
        Assert.Equal("concluida", fundacao.GetProperty("status").GetString());
        Assert.Equal(100m, fundacao.GetProperty("percentualConcluido").GetDecimal());
        Assert.Equal(100m, fundacao.GetProperty("percentualPlanejado").GetDecimal());
        Assert.Equal("2026-02-03", fundacao.GetProperty("dataInicioReal").GetString());
        Assert.Equal("2026-03-20", fundacao.GetProperty("dataFimReal").GetString());
        Assert.False(fundacao.GetProperty("atrasada").GetBoolean());

        var estrutura = etapas[1];
        Assert.Equal(16.7m, estrutura.GetProperty("percentualPlanejado").GetDecimal());
        Assert.Equal(50m, estrutura.GetProperty("percentualConcluido").GetDecimal());
        Assert.Equal(JsonValueKind.Null, estrutura.GetProperty("dataFimReal").ValueKind);
        Assert.False(estrutura.GetProperty("atrasada").GetBoolean());

        Assert.True(etapas[2].GetProperty("atrasada").GetBoolean());
    }

    [Fact]
    public async Task Dashboard_admin_etapa_sem_datas_fica_fora_do_planejado_com_aviso()
    {
        var c = await CriarCenarioAsync();
        // Real = (40 x 50 + 20 x 50) / 100 = 30,0. Planejado so da 1a: 10/10 a 30/10, hoje 20/10 = 50,0. SPI = 0,60.
        await SemearEtapaAsync(c, "Com datas", 1, 40m, 50m, inicio: new DateOnly(2026, 10, 10), fim: new DateOnly(2026, 10, 30));
        await SemearEtapaAsync(c, "Sem datas", 2, 20m, 50m, inicio: new DateOnly(2026, 10, 1));

        using var response = await GetDashboardAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);
        var ind = json.GetProperty("indicadores");

        Assert.Equal(30.0m, ind.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(50.0m, ind.GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(0.60m, ind.GetProperty("spi").GetDecimal());
        Assert.Equal(1, ind.GetProperty("etapasSemDatas").GetInt32());
        Assert.Equal(1, json.GetProperty("avisos").GetArrayLength());
        Assert.Contains("1 etapa(s)", json.GetProperty("avisos")[0].GetString());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("etapas")[1].GetProperty("percentualPlanejado").ValueKind);
    }

    [Fact]
    public async Task Dashboard_admin_etapas_fora_da_janela_valem_0_antes_do_inicio_e_100_depois_do_fim()
    {
        var c = await CriarCenarioAsync();
        await SemearEtapaAsync(c, "Futura", 1, 0m, 50m, status: "nao_iniciada",
            inicio: new DateOnly(2026, 11, 1), fim: new DateOnly(2026, 12, 1));
        await SemearEtapaAsync(c, "Passada", 2, 80m, 50m,
            inicio: new DateOnly(2026, 1, 1), fim: new DateOnly(2026, 2, 1));

        using var response = await GetDashboardAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);
        var etapas = json.GetProperty("etapas");

        Assert.Equal(0m, etapas[0].GetProperty("percentualPlanejado").GetDecimal());
        Assert.Equal(100m, etapas[1].GetProperty("percentualPlanejado").GetDecimal());
        // Planejado = (0 x 50 + 100 x 50) / 100 = 50; real = (0 x 50 + 80 x 50) / 100 = 40; SPI = 0,80.
        Assert.Equal(50.0m, json.GetProperty("indicadores").GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(0.80m, json.GetProperty("indicadores").GetProperty("spi").GetDecimal());
    }

    [Fact]
    public async Task Dashboard_admin_spi_cpi_e_margem_percentual_nulos_quando_nao_ha_base_de_calculo()
    {
        var c = await CriarCenarioAsync();
        // Etapa so no futuro: planejado 0 (SPI nulo). Sem lancamentos (CPI nulo) e sem medicao (margem % nula).
        await SemearEtapaAsync(c, "Futura", 1, 10m, 10m, inicio: new DateOnly(2026, 11, 1), fim: new DateOnly(2026, 12, 1));

        using var response = await GetDashboardAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(10.0m, json.GetProperty("indicadores").GetProperty("avancoReal").GetDecimal());
        Assert.Equal(0m, json.GetProperty("indicadores").GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("indicadores").GetProperty("spi").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("indicadores").GetProperty("cpi").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("valores").GetProperty("margemPercentual").ValueKind);
        Assert.Equal(0m, json.GetProperty("valores").GetProperty("custoReal").GetDecimal());
        Assert.Equal(0m, json.GetProperty("valores").GetProperty("margemReais").GetDecimal());
    }

    [Fact]
    public async Task Dashboard_admin_margem_negativa_aparece_com_sinal()
    {
        var c = await CriarCenarioAsync();
        // Medido 10.000; custo 25.000 -> margem -15.000 (-150,0%). Real 50 e planejado 50 -> SPI 1,00. EV 50.000 / 25.000 = CPI 2,00.
        await SemearEtapaAsync(c, "Unica", 1, 50m, 10m, inicio: new DateOnly(2026, 10, 10), fim: new DateOnly(2026, 10, 30));
        await SemearMedicaoAsync(c, MedicaoStatus.Approved, 10_000m, new DateOnly(2026, 9, 1));
        await SemearLancamentoAsync(c, ItemTipo.Material, 25_000m, new DateOnly(2026, 9, 1));

        using var response = await GetDashboardAsync(c, UserRole.Master);
        var json = await JsonAsync(response);
        var valores = json.GetProperty("valores");

        Assert.Equal(-15_000m, valores.GetProperty("margemReais").GetDecimal());
        Assert.Equal(-150.0m, valores.GetProperty("margemPercentual").GetDecimal());
        Assert.Equal(90_000m, valores.GetProperty("valorAMedir").GetDecimal());
        Assert.Equal(1.00m, json.GetProperty("indicadores").GetProperty("spi").GetDecimal());
        Assert.Equal(2.00m, json.GetProperty("indicadores").GetProperty("cpi").GetDecimal());
    }

    [Fact]
    public async Task Dashboard_admin_obra_sem_etapas_lancamentos_e_medicoes_devolve_zeros_e_nulos_sem_500()
    {
        var c = await CriarCenarioAsync(valorContratado: 80_000m, semDatas: true);

        using var response = await GetDashboardAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var valores = json.GetProperty("valores");
        Assert.Equal(80_000m, valores.GetProperty("valorContratado").GetDecimal());
        Assert.Equal(0m, valores.GetProperty("valorMedido").GetDecimal());
        Assert.Equal(80_000m, valores.GetProperty("valorAMedir").GetDecimal());
        Assert.Equal(0m, valores.GetProperty("custoReal").GetDecimal());
        Assert.Equal(0m, valores.GetProperty("valorAgregado").GetDecimal());
        Assert.Equal(0m, valores.GetProperty("margemReais").GetDecimal());
        Assert.Equal(JsonValueKind.Null, valores.GetProperty("margemPercentual").ValueKind);

        var ind = json.GetProperty("indicadores");
        Assert.Equal(0m, ind.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(0m, ind.GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(JsonValueKind.Null, ind.GetProperty("spi").ValueKind);
        Assert.Equal(JsonValueKind.Null, ind.GetProperty("cpi").ValueKind);

        var prazo = json.GetProperty("prazo");
        Assert.Equal(JsonValueKind.Null, prazo.GetProperty("diasRestantes").ValueKind);
        Assert.Equal(0, prazo.GetProperty("atrasoDias").GetInt32());
        Assert.Equal(JsonValueKind.Null, prazo.GetProperty("desvioProjetadoDias").ValueKind);

        Assert.Equal(0, json.GetProperty("etapas").GetArrayLength());
        Assert.Equal(0, json.GetProperty("serieMensal").GetArrayLength());
        // As tres categorias continuam presentes, zeradas.
        Assert.Equal(3, json.GetProperty("custoPorCategoria").GetArrayLength());
        Assert.All(
            json.GetProperty("custoPorCategoria").EnumerateArray(),
            x => Assert.Equal(0m, x.GetProperty("valor").GetDecimal()));
    }

    [Fact]
    public async Task Dashboard_admin_prazo_vencido_mostra_atraso_e_dias_restantes_negativos()
    {
        var c = await CriarCenarioAsync(dataPrevisao: new DateOnly(2026, 10, 15));

        using var response = await GetDashboardAsync(c, UserRole.Admin);
        var prazo = (await JsonAsync(response)).GetProperty("prazo");

        Assert.Equal(-5, prazo.GetProperty("diasRestantes").GetInt32());
        Assert.Equal(5, prazo.GetProperty("atrasoDias").GetInt32());
    }

    // ===== Acesso: comparativo =====

    [Fact]
    public async Task Comparativo_sem_token_recebe_401()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetComparativoAsync(c, null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(0, c.Admin.ChamadasComparativo);
    }

    [Fact]
    public async Task Comparativo_cliente_recebe_403_antes_de_validar_a_query_e_sem_consultar()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetComparativoAsync(c, UserRole.Client, "?status=invalido");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(0, c.Admin.ChamadasComparativo);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Comparativo_admin_e_master_recebem_200_com_uma_unica_consulta(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetComparativoAsync(c, role);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1, c.Admin.ChamadasComparativo);
        Assert.Equal(DashboardAdminService.LimiteComparativo, c.Admin.UltimoLimite);
    }

    // ===== Comparativo: conteudo =====

    [Fact]
    public async Task Comparativo_ordena_por_nome_e_calcula_os_indicadores_de_cada_obra()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAAsync(c);
        await c.Obras.CreateAsync(new Obra
        {
            Id = Guid.NewGuid(),
            Nome = "Casa Alfa",
            ValorContratado = 10_000m,
            Status = ObraStatus.Pausada,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

        using var response = await GetComparativoAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            new[] { "formulasProvisorias", "geradoEm", "items", "limite", "rotuloFormulas", "truncado" },
            Chaves(json));
        Assert.False(json.GetProperty("truncado").GetBoolean());
        Assert.Equal(200, json.GetProperty("limite").GetInt32());
        Assert.True(json.GetProperty("formulasProvisorias").GetBoolean());

        var itens = json.GetProperty("items");
        Assert.Equal(
            new[] { "Casa Alfa", "Edificio Horizonte", "Residencial Aurora" },
            itens.EnumerateArray().Select(x => x.GetProperty("nome").GetString()).ToArray());
        Assert.Equal(
            new[]
            {
                "avancoPlanejado", "avancoReal", "cpi", "custoReal", "diasRestantes", "margemPercentual", "nome", "obraId",
                "spi", "status", "valorContratado", "valorMedido"
            },
            Chaves(itens[0]));

        // Residencial Aurora = cenario A.
        var aurora = itens[2];
        Assert.Equal(ObraId, aurora.GetProperty("obraId").GetGuid());
        Assert.Equal("EmAndamento", aurora.GetProperty("status").GetString());
        Assert.Equal(100_000m, aurora.GetProperty("valorContratado").GetDecimal());
        Assert.Equal(50_000m, aurora.GetProperty("valorMedido").GetDecimal());
        Assert.Equal(30_000m, aurora.GetProperty("custoReal").GetDecimal());
        Assert.Equal(40.0m, aurora.GetProperty("margemPercentual").GetDecimal());
        Assert.Equal(70.0m, aurora.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(50.0m, aurora.GetProperty("avancoPlanejado").GetDecimal());
        Assert.Equal(1.40m, aurora.GetProperty("spi").GetDecimal());
        Assert.Equal(2.33m, aurora.GetProperty("cpi").GetDecimal());
        Assert.Equal(72, aurora.GetProperty("diasRestantes").GetInt32());

        // Edificio Horizonte (OutraObraId): so tem a medicao de 77.777 e o lancamento de 88.888 semeados no cenario A.
        var horizonte = itens[1];
        Assert.Equal(555_000m, horizonte.GetProperty("valorContratado").GetDecimal());
        Assert.Equal(77_777m, horizonte.GetProperty("valorMedido").GetDecimal());
        Assert.Equal(88_888m, horizonte.GetProperty("custoReal").GetDecimal());
        Assert.Equal(253, horizonte.GetProperty("diasRestantes").GetInt32());

        // Casa Alfa: nada cadastrado = zeros e indicadores nulos.
        var alfa = itens[0];
        Assert.Equal("Pausada", alfa.GetProperty("status").GetString());
        Assert.Equal(0m, alfa.GetProperty("custoReal").GetDecimal());
        Assert.Equal(0m, alfa.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(JsonValueKind.Null, alfa.GetProperty("spi").ValueKind);
        Assert.Equal(JsonValueKind.Null, alfa.GetProperty("cpi").ValueKind);
        Assert.Equal(JsonValueKind.Null, alfa.GetProperty("margemPercentual").ValueKind);
        Assert.Equal(JsonValueKind.Null, alfa.GetProperty("diasRestantes").ValueKind);
    }

    // ===== Comparativo: filtros (chegam ao repositorio = SQL) =====

    [Fact]
    public async Task Comparativo_filtra_por_status_no_repositorio()
    {
        var c = await CriarCenarioAsync();
        await c.Obras.CreateAsync(new Obra
        {
            Id = Guid.NewGuid(), Nome = "Casa Alfa", ValorContratado = 1m, Status = ObraStatus.Pausada,
            CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow
        });

        using var response = await GetComparativoAsync(c, UserRole.Admin, "?status=pausada");
        var itens = (await JsonAsync(response)).GetProperty("items");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(ObraStatus.Pausada, c.Admin.UltimoStatus);
        Assert.Equal(1, itens.GetArrayLength());
        Assert.Equal("Casa Alfa", itens[0].GetProperty("nome").GetString());
    }

    [Theory]
    [InlineData("?status=EmAndamento")]
    [InlineData("?status=xpto")]
    [InlineData("?status=0")]
    public async Task Comparativo_status_fora_de_em_andamento_concluida_pausada_retorna_400_sem_consultar(string query)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetComparativoAsync(c, UserRole.Admin, query);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(json.GetProperty("errors").TryGetProperty("status", out _));
        Assert.Equal(0, c.Admin.ChamadasComparativo);
    }

    [Fact]
    public async Task Comparativo_busca_trata_percentual_e_underscore_como_texto_literal()
    {
        var c = await CriarCenarioAsync();
        foreach (var nome in new[] { "Torre 100% Norte", "Torre 100X Sul", "Casa_A", "CasaXA" })
        {
            await c.Obras.CreateAsync(new Obra
            {
                Id = Guid.NewGuid(), Nome = nome, ValorContratado = 1m, Status = ObraStatus.EmAndamento,
                CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow
            });
        }

        using var porcento = await GetComparativoAsync(c, UserRole.Admin, "?busca=" + Uri.EscapeDataString("100%"));
        Assert.Equal("100%", c.Admin.UltimaBusca);
        Assert.Equal(
            new[] { "Torre 100% Norte" },
            (await JsonAsync(porcento)).GetProperty("items").EnumerateArray().Select(x => x.GetProperty("nome").GetString()).ToArray());

        using var sublinhado = await GetComparativoAsync(c, UserRole.Admin, "?busca=" + Uri.EscapeDataString("a_a"));
        Assert.Equal(
            new[] { "Casa_A" },
            (await JsonAsync(sublinhado)).GetProperty("items").EnumerateArray().Select(x => x.GetProperty("nome").GetString()).ToArray());
    }

    [Fact]
    public async Task Comparativo_busca_em_branco_vira_sem_filtro_e_maior_que_150_retorna_400()
    {
        var c = await CriarCenarioAsync();

        using var branco = await GetComparativoAsync(c, UserRole.Admin, "?busca=%20%20");
        Assert.Equal(HttpStatusCode.OK, branco.StatusCode);
        Assert.Null(c.Admin.UltimaBusca);

        using var limite = await GetComparativoAsync(c, UserRole.Admin, "?busca=" + new string('a', 150));
        Assert.Equal(HttpStatusCode.OK, limite.StatusCode);

        var antes = c.Admin.ChamadasComparativo;
        using var longa = await GetComparativoAsync(c, UserRole.Admin, "?busca=" + new string('a', 151));
        var json = await JsonAsync(longa);

        Assert.Equal(HttpStatusCode.BadRequest, longa.StatusCode);
        Assert.True(json.GetProperty("errors").TryGetProperty("busca", out _));
        Assert.Equal(antes, c.Admin.ChamadasComparativo);
    }

    [Fact]
    public async Task Comparativo_sem_resultado_devolve_lista_vazia_e_nao_truncada()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetComparativoAsync(c, UserRole.Admin, "?status=concluida");
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(0, json.GetProperty("items").GetArrayLength());
        Assert.False(json.GetProperty("truncado").GetBoolean());
    }

    [Fact]
    public async Task Comparativo_acima_de_200_obras_devolve_200_e_marca_truncado()
    {
        var c = await CriarCenarioAsync();
        for (var i = 0; i < 199; i++)
        {
            await c.Obras.CreateAsync(new Obra
            {
                Id = Guid.NewGuid(), Nome = $"Massa {i:000}", ValorContratado = 1m, Status = ObraStatus.EmAndamento,
                CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow
            });
        }

        // 199 + 2 do cenario = 201 obras.
        using var response = await GetComparativoAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(200, json.GetProperty("items").GetArrayLength());
        Assert.True(json.GetProperty("truncado").GetBoolean());
        // Ordenado por nome: a ultima (Residencial Aurora) ficou de fora.
        Assert.DoesNotContain(
            json.GetProperty("items").EnumerateArray(),
            x => x.GetProperty("nome").GetString() == "Residencial Aurora");
    }

    [Fact]
    public async Task Comparativo_com_exatamente_200_obras_nao_e_truncado()
    {
        var c = await CriarCenarioAsync();
        for (var i = 0; i < 198; i++)
        {
            await c.Obras.CreateAsync(new Obra
            {
                Id = Guid.NewGuid(), Nome = $"Massa {i:000}", ValorContratado = 1m, Status = ObraStatus.EmAndamento,
                CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow
            });
        }

        using var response = await GetComparativoAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(200, json.GetProperty("items").GetArrayLength());
        Assert.False(json.GetProperty("truncado").GetBoolean());
    }

    [Fact]
    public void Padrao_de_busca_do_repositorio_escapa_barra_percentual_e_underscore()
    {
        Assert.Equal(@"%50\%\_\\x%", DashboardAdminRepository.PadraoBusca(@"50%_\x"));
        Assert.Equal("%Aurora%", DashboardAdminRepository.PadraoBusca("Aurora"));
        Assert.Null(DashboardAdminRepository.PadraoBusca(null));
        Assert.Null(DashboardAdminRepository.PadraoBusca(string.Empty));
    }

    // ===== Regra 7: custo real e margem nunca chegam ao cliente =====

    [Fact]
    public async Task Json_do_dashboard_do_cliente_nao_tem_custo_margem_spi_cpi_nem_o_valor_dos_lancamentos()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAAsync(c);
        await SemearLancamentoAsync(c, ItemTipo.Material, 98_765.43m, new DateOnly(2026, 9, 1), visivelCliente: true);

        using var response = await GetAsync(c.Client, $"/obras/{ObraId}/dashboard", UserRole.Client, c.ClienteId);
        var texto = await response.Content.ReadAsStringAsync();
        var json = JsonDocument.Parse(texto).RootElement;

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var chaves = new List<string>();
        ColetarChaves(json, chaves);
        foreach (var chave in chaves.Select(k => k.ToLowerInvariant()))
        {
            foreach (var proibido in new[] { "custo", "margem", "spi", "cpi", "agregado", "formulas", "indicadores", "peso" })
            {
                Assert.DoesNotContain(proibido, chave);
            }
        }

        // Nenhum valor derivado do financeiro: custo total 128.765,43, o lancamento de 98.765,43 e parcelas (15.000 e 25.000;
        // 10.000 e 30.000 ficam de fora porque coincidem com prefixos de valores legitimos do cliente, como 100000 e 30000).
        foreach (var valor in new[] { "98765.43", "128765.43", "15000", "25000" })
        {
            Assert.DoesNotContain($":{valor}", texto);
        }

        Assert.Equal(
            new[] { "avancoFisicoPercentual", "avancoPorEtapa", "medidoPorMes", "obra", "prazo", "valores" },
            Chaves(json));
    }

    [Fact]
    public void Tipo_de_resposta_do_dashboard_do_cliente_nao_alcanca_nenhum_campo_de_custo_ou_margem()
    {
        var visitados = new HashSet<Type>();
        var nomes = new List<string>();
        PercorrerTipo(typeof(DashboardClienteResponse), visitados, nomes);

        Assert.NotEmpty(nomes);
        Assert.DoesNotContain(typeof(DashboardAdminResponse), visitados);
        Assert.DoesNotContain(typeof(ComparativoResponse), visitados);
        foreach (var nome in nomes.Select(n => n.ToLowerInvariant()))
        {
            foreach (var proibido in new[] { "custo", "margem", "spi", "cpi", "agregado", "formulas", "peso" })
            {
                Assert.DoesNotContain(proibido, nome);
            }
        }
    }

    [Fact]
    public void Somente_as_duas_rotas_novas_usam_o_servico_admin_e_ambas_exigem_AdminOrMaster()
    {
        var fontes = _factory.Services.GetServices<EndpointDataSource>();
        var rotasAdmin = new HashSet<string>();

        foreach (var endpoint in fontes.SelectMany(f => f.Endpoints).OfType<RouteEndpoint>().Distinct())
        {
            var metodo = endpoint.Metadata.GetMetadata<MethodInfo>();
            if (metodo is null)
            {
                continue;
            }

            var tipos = metodo.GetParameters().Select(p => p.ParameterType).ToList();
            var usaServicoAdmin = tipos.Contains(typeof(DashboardAdminService)) || tipos.Contains(typeof(IDashboardAdminRepository));
            var usaServicoCliente = tipos.Contains(typeof(DashboardClienteService));

            // Uma rota nunca mistura os dois mundos (o cliente nao pode receber o servico que le o financeiro).
            Assert.False(usaServicoAdmin && usaServicoCliente, endpoint.RoutePattern.RawText);

            if (usaServicoAdmin)
            {
                rotasAdmin.Add(endpoint.RoutePattern.RawText!);
                Assert.Contains(
                    endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(),
                    a => a.Policy == "AdminOrMaster");
            }

            // Toda rota que declara o DTO novo como resposta tambem e uma das duas.
            var declaraDtoAdmin = endpoint.Metadata
                .GetOrderedMetadata<Microsoft.AspNetCore.Http.Metadata.IProducesResponseTypeMetadata>()
                .Any(m => m.Type == typeof(DashboardAdminResponse) || m.Type == typeof(ComparativoResponse));
            if (declaraDtoAdmin)
            {
                Assert.True(usaServicoAdmin, endpoint.RoutePattern.RawText);
            }
        }

        Assert.Equal(
            new[] { "/dashboard/comparativo", "/obras/{obraId:guid}/dashboard-admin" },
            rotasAdmin.Order(StringComparer.Ordinal).ToArray());
    }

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

    private static void PercorrerTipo(Type tipo, HashSet<Type> visitados, List<string> nomes)
    {
        if (!visitados.Add(tipo))
        {
            return;
        }

        foreach (var propriedade in tipo.GetProperties(BindingFlags.Public | BindingFlags.Instance))
        {
            nomes.Add(propriedade.Name);

            var alvo = propriedade.PropertyType;
            if (alvo.IsGenericType)
            {
                foreach (var argumento in alvo.GetGenericArguments())
                {
                    Visitar(argumento);
                }
            }
            else
            {
                Visitar(alvo);
            }
        }

        void Visitar(Type t)
        {
            var real = Nullable.GetUnderlyingType(t) ?? t;
            if (real.Namespace is not null && real.Namespace.StartsWith("KhazObras", StringComparison.Ordinal))
            {
                PercorrerTipo(real, visitados, nomes);
            }
        }
    }
}
