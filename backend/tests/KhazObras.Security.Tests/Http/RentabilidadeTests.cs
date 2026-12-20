using System.Net;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Rentabilidade;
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
/// GET /obras/{obraId}/rentabilidade, pipeline HTTP real com repositorios em memoria: acesso (401, 403 Client sem vazar dados,
/// 404), numeros conferidos a mao, isolamento entre obras, casos de borda (sem medicao, so custo, margem negativa, recebido
/// nulo, avanco zero, serie com buraco, teto de meses), consistencia com o dashboard admin e a garantia de que custo e margem
/// NUNCA chegam ao cliente. "Hoje" = 2026-10-20 (relogio fixo 15:00 UTC).
/// </summary>
public sealed class RentabilidadeTests : IClassFixture<ApiFactory>
{
    private static readonly Guid ObraId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    private static readonly Guid OutraObraId = Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
    private static readonly DateTimeOffset Agora = new(2026, 10, 20, 15, 0, 0, TimeSpan.Zero);

    private readonly ApiFactory _factory;

    public RentabilidadeTests(ApiFactory factory) => _factory = factory;

    private sealed class RelogioFixo : TimeProvider
    {
        private readonly DateTimeOffset _agora;

        public RelogioFixo(DateTimeOffset agora) => _agora = agora;

        public override DateTimeOffset GetUtcNow() => _agora;
    }

    private sealed record Cenario(
        HttpClient Client,
        FakeEtapaRepository Etapas,
        FakeMedicaoRepository Medicoes,
        FakeContratoRepository Contratos,
        FakeFinanceiroRepository Financeiro,
        Guid ClienteId);

    private async Task<Cenario> CriarCenarioAsync()
    {
        var obras = new FakeObraRepository();
        var etapas = new FakeEtapaRepository();
        var medicoes = new FakeMedicaoRepository();
        var contratos = new FakeContratoRepository(medicoes);
        var financeiro = new FakeFinanceiroRepository();
        var admin = new FakeDashboardAdminRepository(obras, etapas, medicoes, financeiro);
        var cliente = new FakeDashboardClienteRepository(obras, etapas, medicoes, contratos);
        var rentabilidade = new FakeRentabilidadeRepository(medicoes, contratos);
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
                services.AddSingleton<IDashboardAdminRepository>(admin);
                services.AddSingleton<IDashboardClienteRepository>(cliente);
                services.AddSingleton<IRentabilidadeRepository>(rentabilidade);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<ILogAuditoriaRepository>(new FakeLogAuditoriaRepository());
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<TimeProvider>(new RelogioFixo(Agora));
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, etapas, medicoes, contratos, financeiro, clienteId);
    }

    private static async Task SemearEtapaAsync(Cenario c, decimal concluido, decimal peso, Guid? obraId = null) =>
        await c.Etapas.CreateAsync(new Etapa
        {
            Id = Guid.NewGuid(),
            ObraId = obraId ?? ObraId,
            Nome = "Etapa",
            Ordem = 1,
            PercentualConcluido = concluido,
            PercentualPeso = peso,
            Status = "em_andamento",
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

    /// <summary>Contrato da obra com os pagamentos dados (grava direto, sem as regras do INSERT condicional).</summary>
    private static async Task SemearPagamentosAsync(Cenario c, Guid obraId, params decimal[] valores)
    {
        var contrato = await c.Contratos.CreateAsync(new Contrato
        {
            Id = Guid.NewGuid(),
            ObraId = obraId,
            Numero = $"CT-{Guid.NewGuid():N}"[..12],
            ValorContratado = 1m,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

        foreach (var valor in valores)
        {
            c.Contratos.SemearPagamento(new Pagamento
            {
                Id = Guid.NewGuid(),
                ContratoId = contrato.Id,
                Valor = valor,
                DataPagamento = new DateOnly(2026, 9, 25),
                CreatedAt = DateTime.UtcNow
            });
        }
    }

    /// <summary>
    /// Cenario A (conferido a mao; os mesmos numeros de RentabilidadeCalculoTests). Contratado 100.000; etapas peso 40 a 100% e
    /// peso 60 a 50% = avanco real 70. Medido 50.000 (30.000 em ago + 20.000 NF em set; a pendente de 99.999 nao conta);
    /// faturado 20.000; recebido 20.000 (12.000 + 8.000). Custo 47.000: MaoDeObra 15.000 (jun), Material 22.000 (ago),
    /// Equipamento 10.000 (out). Julho sem movimento. A OUTRA obra recebe valores bem diferentes que nao podem aparecer.
    /// </summary>
    private static async Task SemearCenarioAsync(Cenario c)
    {
        await SemearEtapaAsync(c, 100m, 40m);
        await SemearEtapaAsync(c, 50m, 60m);
        await SemearEtapaAsync(c, 10m, 10m, OutraObraId);

        await SemearMedicaoAsync(c, MedicaoStatus.Approved, 30_000m, new DateOnly(2026, 8, 1));
        await SemearMedicaoAsync(c, MedicaoStatus.InvoiceIssued, 20_000m, new DateOnly(2026, 9, 15));
        await SemearMedicaoAsync(c, MedicaoStatus.PendingApproval, 99_999m, new DateOnly(2026, 10, 1));
        await SemearMedicaoAsync(c, MedicaoStatus.InvoiceIssued, 77_777m, new DateOnly(2026, 8, 1), OutraObraId);

        await SemearLancamentoAsync(c, ItemTipo.MaoDeObra, 15_000m, new DateOnly(2026, 6, 1));
        await SemearLancamentoAsync(c, ItemTipo.Material, 22_000m, new DateOnly(2026, 8, 1));
        await SemearLancamentoAsync(c, ItemTipo.Equipamento, 10_000m, new DateOnly(2026, 10, 1));
        await SemearLancamentoAsync(c, ItemTipo.Material, 88_888m, new DateOnly(2026, 9, 1), OutraObraId);

        await SemearPagamentosAsync(c, ObraId, 12_000m, 8_000m);
        await SemearPagamentosAsync(c, OutraObraId, 5_555m);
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

    private static Task<HttpResponseMessage> GetRentabilidadeAsync(
        Cenario c, UserRole? role, Guid? obraId = null, string query = "") =>
        GetAsync(c.Client, $"/obras/{obraId ?? ObraId}/rentabilidade{query}", role);

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();

    private static string[] Chaves(JsonElement elemento) =>
        elemento.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal).ToArray();

    private static decimal[] Decimais(JsonElement lista, string campo) =>
        lista.EnumerateArray().Select(p => p.GetProperty(campo).GetDecimal()).ToArray();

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

        using var response = await GetRentabilidadeAsync(c, null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(string.Empty, await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Cliente_da_propria_obra_recebe_403_sem_vazar_dados()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var propria = await GetAsync(c.Client, $"/obras/{ObraId}/rentabilidade", UserRole.Client, c.ClienteId);
        var texto = await propria.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.Forbidden, propria.StatusCode);
        Assert.DoesNotContain("Residencial Aurora", texto);
        Assert.DoesNotContain("margem", texto, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("custo", texto, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("47000", texto);
    }

    [Fact]
    public async Task Cliente_de_obra_alheia_ou_inexistente_recebe_403()
    {
        var c = await CriarCenarioAsync();

        using var alheia = await GetAsync(c.Client, $"/obras/{OutraObraId}/rentabilidade", UserRole.Client, c.ClienteId);
        using var inexistente = await GetAsync(c.Client, $"/obras/{Guid.NewGuid()}/rentabilidade", UserRole.Client, c.ClienteId);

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

        using var response = await GetRentabilidadeAsync(c, role, Guid.NewGuid());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Admin_e_master_recebem_200(UserRole role)
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetRentabilidadeAsync(c, role);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ===== Conteudo =====

    [Fact]
    public async Task Cenario_A_devolve_receita_custo_margem_projecao_e_serie_conferidos_a_mao()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetRentabilidadeAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            new[]
            {
                "avisos", "custo", "formulasProvisorias", "hoje", "limiteMeses", "margem", "obraId", "projecao", "receita",
                "rotuloFormulas", "serieMensal", "truncado"
            },
            Chaves(json));
        Assert.Equal(ObraId, json.GetProperty("obraId").GetGuid());
        Assert.Equal("2026-10-20", json.GetProperty("hoje").GetString());
        Assert.True(json.GetProperty("formulasProvisorias").GetBoolean());
        Assert.False(string.IsNullOrWhiteSpace(json.GetProperty("rotuloFormulas").GetString()));
        Assert.Equal(120, json.GetProperty("limiteMeses").GetInt32());
        Assert.False(json.GetProperty("truncado").GetBoolean());
        Assert.Equal(0, json.GetProperty("avisos").GetArrayLength());

        var receita = json.GetProperty("receita");
        Assert.Equal(
            new[] { "saldoAMedir", "valorContratado", "valorFaturado", "valorMedido", "valorRecebido" }, Chaves(receita));
        Assert.Equal(100_000m, receita.GetProperty("valorContratado").GetDecimal());
        Assert.Equal(50_000m, receita.GetProperty("valorMedido").GetDecimal());
        Assert.Equal(20_000m, receita.GetProperty("valorFaturado").GetDecimal());
        Assert.Equal(20_000m, receita.GetProperty("valorRecebido").GetDecimal());
        Assert.Equal(50_000m, receita.GetProperty("saldoAMedir").GetDecimal());

        var custo = json.GetProperty("custo");
        Assert.Equal(new[] { "custoPorCategoria", "custoReal" }, Chaves(custo));
        Assert.Equal(47_000m, custo.GetProperty("custoReal").GetDecimal());
        var categorias = custo.GetProperty("custoPorCategoria");
        Assert.Equal(
            new[] { "MaoDeObra", "Material", "Equipamento" },
            categorias.EnumerateArray().Select(x => x.GetProperty("categoria").GetString()).ToArray());
        Assert.Equal(new[] { 15_000m, 22_000m, 10_000m }, Decimais(categorias, "valor"));
        Assert.Equal(new[] { 31.9m, 46.8m, 21.3m }, Decimais(categorias, "percentualDoCusto"));
        Assert.Equal(new[] { 30.0m, 44.0m, 20.0m }, Decimais(categorias, "percentualDaReceita"));

        var margem = json.GetProperty("margem");
        Assert.Equal(new[] { "margemDeCaixaReais", "margemPercentual", "margemReais" }, Chaves(margem));
        Assert.Equal(3_000m, margem.GetProperty("margemReais").GetDecimal());
        Assert.Equal(6.0m, margem.GetProperty("margemPercentual").GetDecimal());
        Assert.Equal(-27_000m, margem.GetProperty("margemDeCaixaReais").GetDecimal());

        var projecao = json.GetProperty("projecao");
        Assert.Equal(
            new[] { "avancoReal", "custoEstimadoNoTermino", "margemProjetadaPercentual", "margemProjetadaReais" },
            Chaves(projecao));
        Assert.Equal(70.0m, projecao.GetProperty("avancoReal").GetDecimal());
        Assert.Equal(67_142.86m, projecao.GetProperty("custoEstimadoNoTermino").GetDecimal());
        Assert.Equal(32_857.14m, projecao.GetProperty("margemProjetadaReais").GetDecimal());
        Assert.Equal(32.9m, projecao.GetProperty("margemProjetadaPercentual").GetDecimal());

        var serie = json.GetProperty("serieMensal");
        Assert.Equal(
            new[]
            {
                "custoReal", "custoRealAcumulado", "margem", "margemAcumulada", "mes", "receitaMedida", "receitaMedidaAcumulada"
            },
            Chaves(serie[0]));
        Assert.Equal(
            new[] { "2026-06-01", "2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01" },
            serie.EnumerateArray().Select(m => m.GetProperty("mes").GetString()).ToArray());
        Assert.Equal(new[] { 0m, 0m, 30_000m, 20_000m, 0m }, Decimais(serie, "receitaMedida"));
        Assert.Equal(new[] { 15_000m, 0m, 22_000m, 0m, 10_000m }, Decimais(serie, "custoReal"));
        Assert.Equal(new[] { -15_000m, 0m, 8_000m, 20_000m, -10_000m }, Decimais(serie, "margem"));
        Assert.Equal(new[] { 0m, 0m, 30_000m, 50_000m, 50_000m }, Decimais(serie, "receitaMedidaAcumulada"));
        Assert.Equal(new[] { 15_000m, 15_000m, 37_000m, 37_000m, 47_000m }, Decimais(serie, "custoRealAcumulado"));
        Assert.Equal(new[] { -15_000m, -15_000m, -7_000m, 13_000m, 3_000m }, Decimais(serie, "margemAcumulada"));
    }

    [Fact]
    public async Task Dados_de_outra_obra_nao_entram_em_nenhum_total()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var response = await GetRentabilidadeAsync(c, UserRole.Admin);
        var texto = await response.Content.ReadAsStringAsync();

        foreach (var alheio in new[] { "77777", "88888", "5555", "555000", "Edificio Horizonte" })
        {
            Assert.DoesNotContain(alheio, texto);
        }

        using var daOutra = await GetRentabilidadeAsync(c, UserRole.Admin, OutraObraId);
        var json = await JsonAsync(daOutra);
        Assert.Equal(77_777m, json.GetProperty("receita").GetProperty("valorMedido").GetDecimal());
        Assert.Equal(77_777m, json.GetProperty("receita").GetProperty("valorFaturado").GetDecimal());
        Assert.Equal(5_555m, json.GetProperty("receita").GetProperty("valorRecebido").GetDecimal());
        Assert.Equal(88_888m, json.GetProperty("custo").GetProperty("custoReal").GetDecimal());
    }

    [Fact]
    public async Task Obra_sem_nada_devolve_200_com_zeros_nulos_e_avisos()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetRentabilidadeAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(0m, json.GetProperty("receita").GetProperty("valorMedido").GetDecimal());
        Assert.Equal(0m, json.GetProperty("receita").GetProperty("valorFaturado").GetDecimal());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("receita").GetProperty("valorRecebido").ValueKind);
        Assert.Equal(100_000m, json.GetProperty("receita").GetProperty("saldoAMedir").GetDecimal());
        Assert.Equal(0m, json.GetProperty("custo").GetProperty("custoReal").GetDecimal());
        Assert.Equal(3, json.GetProperty("custo").GetProperty("custoPorCategoria").GetArrayLength());
        Assert.Equal(0m, json.GetProperty("margem").GetProperty("margemReais").GetDecimal());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("margem").GetProperty("margemPercentual").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("margem").GetProperty("margemDeCaixaReais").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("projecao").GetProperty("custoEstimadoNoTermino").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("projecao").GetProperty("margemProjetadaReais").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("projecao").GetProperty("margemProjetadaPercentual").ValueKind);
        Assert.Equal(0, json.GetProperty("serieMensal").GetArrayLength());
        Assert.Equal(3, Avisos(json).Length);
    }

    [Fact]
    public async Task So_custo_sem_medicao_da_margem_negativa_e_percentual_nulo()
    {
        var c = await CriarCenarioAsync();
        await SemearEtapaAsync(c, 50m, 100m);
        await SemearLancamentoAsync(c, ItemTipo.Material, 12_000m, new DateOnly(2026, 9, 1));

        using var response = await GetRentabilidadeAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(-12_000m, json.GetProperty("margem").GetProperty("margemReais").GetDecimal());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("margem").GetProperty("margemPercentual").ValueKind);
        var material = json.GetProperty("custo").GetProperty("custoPorCategoria").EnumerateArray()
            .Single(x => x.GetProperty("categoria").GetString() == "Material");
        Assert.Equal(100.0m, material.GetProperty("percentualDoCusto").GetDecimal());
        Assert.Equal(JsonValueKind.Null, material.GetProperty("percentualDaReceita").ValueKind);
        // 12.000 / 50 x 100 = 24.000 de custo estimado; margem projetada 76.000 (76,0%).
        Assert.Equal(24_000m, json.GetProperty("projecao").GetProperty("custoEstimadoNoTermino").GetDecimal());
        Assert.Equal(76_000m, json.GetProperty("projecao").GetProperty("margemProjetadaReais").GetDecimal());
        Assert.Equal(76.0m, json.GetProperty("projecao").GetProperty("margemProjetadaPercentual").GetDecimal());
    }

    [Fact]
    public async Task Medicao_acima_do_custo_da_margem_positiva_e_custo_acima_da_medicao_da_negativa_com_sinal()
    {
        var c = await CriarCenarioAsync();
        await SemearEtapaAsync(c, 50m, 100m);
        await SemearMedicaoAsync(c, MedicaoStatus.Approved, 10_000m, new DateOnly(2026, 9, 1));
        await SemearLancamentoAsync(c, ItemTipo.MaoDeObra, 12_500m, new DateOnly(2026, 9, 1));

        using var response = await GetRentabilidadeAsync(c, UserRole.Admin);
        var margem = (await JsonAsync(response)).GetProperty("margem");

        Assert.Equal(-2_500m, margem.GetProperty("margemReais").GetDecimal());
        Assert.Equal(-25.0m, margem.GetProperty("margemPercentual").GetDecimal());
    }

    [Fact]
    public async Task Sem_pagamentos_o_recebido_e_nulo_com_aviso_e_com_pagamento_de_outra_obra_continua_nulo()
    {
        var c = await CriarCenarioAsync();
        await SemearEtapaAsync(c, 50m, 100m);
        await SemearLancamentoAsync(c, ItemTipo.Material, 1_000m, new DateOnly(2026, 9, 1));
        await SemearPagamentosAsync(c, OutraObraId, 4_000m);

        using var response = await GetRentabilidadeAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(JsonValueKind.Null, json.GetProperty("receita").GetProperty("valorRecebido").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("margem").GetProperty("margemDeCaixaReais").ValueKind);
        Assert.Contains(Avisos(json), a => a.StartsWith("Nenhum pagamento registrado", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Avanco_zero_deixa_a_projecao_nula_e_avisa()
    {
        var c = await CriarCenarioAsync();
        await SemearEtapaAsync(c, 0m, 100m);
        await SemearLancamentoAsync(c, ItemTipo.Material, 1_000m, new DateOnly(2026, 9, 1));

        using var response = await GetRentabilidadeAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(0m, json.GetProperty("projecao").GetProperty("avancoReal").GetDecimal());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("projecao").GetProperty("custoEstimadoNoTermino").ValueKind);
        Assert.Contains(Avisos(json), a => a.StartsWith("Avanço real é 0%", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Avanco_baixo_avisa_que_a_projecao_e_instavel()
    {
        var c = await CriarCenarioAsync();
        await SemearEtapaAsync(c, 5m, 100m);
        await SemearLancamentoAsync(c, ItemTipo.Material, 1_000m, new DateOnly(2026, 9, 1));

        using var response = await GetRentabilidadeAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);

        Assert.Equal(20_000m, json.GetProperty("projecao").GetProperty("custoEstimadoNoTermino").GetDecimal());
        Assert.Contains(Avisos(json), a => a.StartsWith("Avanço real abaixo de 10%", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Serie_acima_de_120_meses_devolve_120_e_marca_truncado()
    {
        var c = await CriarCenarioAsync();
        await SemearEtapaAsync(c, 50m, 100m);
        await SemearLancamentoAsync(c, ItemTipo.Material, 100m, new DateOnly(2010, 1, 1));
        await SemearLancamentoAsync(c, ItemTipo.Material, 50m, new DateOnly(2020, 11, 1));

        using var response = await GetRentabilidadeAsync(c, UserRole.Admin);
        var json = await JsonAsync(response);
        var serie = json.GetProperty("serieMensal");

        Assert.True(json.GetProperty("truncado").GetBoolean());
        Assert.Equal(120, serie.GetArrayLength());
        Assert.Equal("2010-01-01", serie[0].GetProperty("mes").GetString());
        Assert.Equal("2019-12-01", serie[119].GetProperty("mes").GetString());
        // Os totais seguem completos mesmo com a serie cortada.
        Assert.Equal(150m, json.GetProperty("custo").GetProperty("custoReal").GetDecimal());
        Assert.Contains(Avisos(json), a => a.Contains("120 meses", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Parametros_de_query_sao_ignorados()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var sem = await GetRentabilidadeAsync(c, UserRole.Admin);
        using var com = await GetRentabilidadeAsync(c, UserRole.Admin, query: "?obraId=" + OutraObraId + "&limite=5");

        Assert.Equal(HttpStatusCode.OK, com.StatusCode);
        Assert.Equal(await sem.Content.ReadAsStringAsync(), await com.Content.ReadAsStringAsync());
    }

    // ===== Consistencia com o dashboard admin =====

    [Fact]
    public async Task Medido_custo_e_margem_batem_com_o_dashboard_admin()
    {
        var c = await CriarCenarioAsync();
        await SemearCenarioAsync(c);

        using var rentabilidade = await GetRentabilidadeAsync(c, UserRole.Admin);
        using var dashboard = await GetAsync(c.Client, $"/obras/{ObraId}/dashboard-admin", UserRole.Admin);
        var r = await JsonAsync(rentabilidade);
        var d = await JsonAsync(dashboard);
        var valores = d.GetProperty("valores");

        Assert.Equal(HttpStatusCode.OK, dashboard.StatusCode);
        Assert.Equal(valores.GetProperty("valorContratado").GetDecimal(), r.GetProperty("receita").GetProperty("valorContratado").GetDecimal());
        Assert.Equal(valores.GetProperty("valorMedido").GetDecimal(), r.GetProperty("receita").GetProperty("valorMedido").GetDecimal());
        Assert.Equal(valores.GetProperty("valorAMedir").GetDecimal(), r.GetProperty("receita").GetProperty("saldoAMedir").GetDecimal());
        Assert.Equal(valores.GetProperty("custoReal").GetDecimal(), r.GetProperty("custo").GetProperty("custoReal").GetDecimal());
        Assert.Equal(valores.GetProperty("margemReais").GetDecimal(), r.GetProperty("margem").GetProperty("margemReais").GetDecimal());
        Assert.Equal(valores.GetProperty("margemPercentual").GetDecimal(), r.GetProperty("margem").GetProperty("margemPercentual").GetDecimal());
        Assert.Equal(
            d.GetProperty("indicadores").GetProperty("avancoReal").GetDecimal(),
            r.GetProperty("projecao").GetProperty("avancoReal").GetDecimal());

        var porCategoriaDashboard = d.GetProperty("custoPorCategoria").EnumerateArray()
            .Select(x => (x.GetProperty("categoria").GetString(), x.GetProperty("valor").GetDecimal()))
            .ToArray();
        var porCategoriaRentabilidade = r.GetProperty("custo").GetProperty("custoPorCategoria").EnumerateArray()
            .Select(x => (x.GetProperty("categoria").GetString(), x.GetProperty("valor").GetDecimal()))
            .ToArray();
        Assert.Equal(porCategoriaDashboard, porCategoriaRentabilidade);

        // Mesma serie mensal: receita medida e custo por mes.
        var serieDashboard = d.GetProperty("serieMensal");
        var serieRentabilidade = r.GetProperty("serieMensal");
        Assert.Equal(serieDashboard.GetArrayLength(), serieRentabilidade.GetArrayLength());
        Assert.Equal(Decimais(serieDashboard, "custoReal"), Decimais(serieRentabilidade, "custoReal"));
        Assert.Equal(Decimais(serieDashboard, "valorMedido"), Decimais(serieRentabilidade, "receitaMedida"));
    }

    // ===== Regra 7: custo e margem nunca chegam ao cliente =====

    [Fact]
    public async Task Json_do_dashboard_do_cliente_continua_sem_custo_margem_rentabilidade_nem_recebido()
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
            foreach (var proibido in new[] { "custo", "margem", "rentabilidade", "recebido", "faturado" })
            {
                Assert.DoesNotContain(proibido, chave);
            }
        }

        // Valores derivados do financeiro nao aparecem: custo 47.000 e as parcelas 15.000 e 22.000 (10.000 fica de fora: e
        // prefixo do contratado 100000).
        foreach (var valor in new[] { "47000", "22000", "15000" })
        {
            Assert.DoesNotContain($":{valor}", texto);
        }
    }

    [Fact]
    public void Tipos_do_cliente_nao_alcancam_o_dto_de_rentabilidade()
    {
        var visitados = new HashSet<Type>();
        Percorrer(typeof(KhazObras.Application.Dtos.Dashboard.DashboardClienteResponse), visitados);

        Assert.NotEmpty(visitados);
        Assert.DoesNotContain(typeof(RentabilidadeResponse), visitados);
        Assert.DoesNotContain(typeof(RentabilidadeReceitaResponse), visitados);
        Assert.DoesNotContain(typeof(RentabilidadeCustoResponse), visitados);
        Assert.DoesNotContain(typeof(RentabilidadeMargemResponse), visitados);
        Assert.DoesNotContain(typeof(RentabilidadeProjecaoResponse), visitados);
        Assert.DoesNotContain(typeof(RentabilidadeMesResponse), visitados);
    }

    [Fact]
    public void Nenhuma_rota_fora_de_AdminOrMaster_declara_o_dto_de_rentabilidade_e_so_a_nova_rota_o_usa()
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

            var usaServico = metodo.GetParameters().Any(p => p.ParameterType == typeof(RentabilidadeService));
            var tiposDeclarados = endpoint.Metadata
                .GetOrderedMetadata<Microsoft.AspNetCore.Http.Metadata.IProducesResponseTypeMetadata>()
                .Select(m => m.Type)
                .OfType<Type>()
                .ToList();
            var alcancaDto = tiposDeclarados.Any(t =>
            {
                var visitados = new HashSet<Type>();
                Percorrer(t, visitados);
                return visitados.Contains(typeof(RentabilidadeResponse));
            });

            if (usaServico || alcancaDto)
            {
                rotas.Add(endpoint.RoutePattern.RawText!);
                Assert.Contains(endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(), a => a.Policy == "AdminOrMaster");
            }
        }

        Assert.Equal(new[] { "/obras/{obraId:guid}/rentabilidade" }, rotas.ToArray());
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
