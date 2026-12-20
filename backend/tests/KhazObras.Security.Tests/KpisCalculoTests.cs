using KhazObras.Application.Services;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>
/// Testes diretos de KpisCalculo (formulas PROVISORIAS dos KPIs: SPI/CPI, prazo e custo). Todos os numeros foram conferidos a
/// mao. "Hoje" = 2026-10-20 salvo quando o teste diz outra data. Quando o engenheiro confirmar as formulas ou houver
/// historico de avanco, e aqui que os valores esperados mudam.
///
/// Cenario base: contratado 100.000; inicio 01/08/2026 e fim previsto 01/12/2026 (122 dias); uma etapa (peso 100) com as mesmas
/// datas previstas e inicio real em 01/08. Hoje = 80 dias depois do inicio: planejado 80/122 = 65,57%.
/// </summary>
public sealed class KpisCalculoTests
{
    private static readonly DateOnly Hoje = new(2026, 10, 20);

    private static DateOnly D(int ano, int mes, int dia) => new(ano, mes, dia);

    private static Obra NovaObra(
        decimal contratado = 100_000m, DateOnly? inicio = null, DateOnly? fim = null, bool comDatas = true) =>
        new()
        {
            Id = Guid.NewGuid(),
            Nome = "Obra",
            ValorContratado = contratado,
            DataInicio = comDatas ? inicio ?? D(2026, 8, 1) : null,
            DataPrevisaoTermino = comDatas ? fim ?? D(2026, 12, 1) : null,
            Status = ObraStatus.EmAndamento
        };

    private static Etapa NovaEtapa(
        decimal concluido, decimal peso = 100m, DateOnly? inicio = null, DateOnly? fim = null,
        DateOnly? inicioReal = null, bool comDatas = true) =>
        new()
        {
            Id = Guid.NewGuid(),
            Nome = "Etapa",
            PercentualPeso = peso,
            PercentualConcluido = concluido,
            DataInicioPrevista = comDatas ? inicio ?? D(2026, 8, 1) : null,
            DataFimPrevista = comDatas ? fim ?? D(2026, 12, 1) : null,
            DataInicioReal = comDatas ? inicioReal ?? D(2026, 8, 1) : null
        };

    private static CustoMes Custo(DateOnly competencia, decimal valor) => new() { Competencia = competencia, Valor = valor };

    private static decimal? R1(decimal? v) => IndicadoresObraCalculo.Arredondar(v, 1);

    private static decimal? R2(decimal? v) => IndicadoresObraCalculo.Arredondar(v, 2);

    private static CustoMes[] CustosDoCenario() =>
    [
        Custo(D(2026, 8, 1), 20_000m), Custo(D(2026, 9, 1), 30_000m), Custo(D(2026, 10, 1), 10_000m)
    ];

    [Fact]
    public void Formulas_continuam_marcadas_como_provisorias_e_o_teto_e_120()
    {
        Assert.True(KpisCalculo.FormulasProvisorias);
        Assert.False(string.IsNullOrWhiteSpace(KpisCalculo.RotuloFormulasProvisorias));
        Assert.Contains("ESTIMATIVA", KpisCalculo.RotuloFormulasProvisorias, StringComparison.Ordinal);
        Assert.Equal(120, KpisCalculo.LimitePontos);
    }

    [Fact]
    public void Cenario_normal_topo_prazo_custo_e_serie_conferidos_a_mao()
    {
        var r = KpisCalculo.Calcular(NovaObra(), [NovaEtapa(50m)], CustosDoCenario(), Hoje);

        // Prazo: planejado 80/122 = 65,6%; real 50%; SPI = 50 / 65,5738 = 0,7625 (0,76).
        Assert.Equal(65.6m, R1(r.AvancoPlanejado));
        Assert.Equal(50m, r.AvancoReal);
        Assert.Equal(0.76m, R2(r.Spi));
        Assert.Equal(D(2026, 8, 1), r.InicioPrevisto);
        Assert.Equal(D(2026, 12, 1), r.FimPrevisto);
        // Ritmo: 80 dias para 50% = 160 dias no total; previsto 122; atraso de 38 dias; fim projetado 08/01/2027.
        Assert.Equal(38, r.DesvioPrazoDias);
        Assert.Equal(D(2027, 1, 8), r.FimProjetado);

        // Custo: EV = 50% x 100.000 = 50.000; AC = 60.000; CPI = 0,8333 (0,83); desvio = 60.000 - 50.000.
        Assert.Equal(100_000m, r.ValorContratado);
        Assert.Equal(50_000m, r.ValorAgregado);
        Assert.Equal(60_000m, r.CustoReal);
        Assert.Equal(0.83m, R2(r.Cpi));
        Assert.Equal(10_000m, r.DesvioCusto);

        Assert.False(r.Truncado);
        Assert.Empty(r.Avisos);
    }

    [Fact]
    public void Serie_mensal_tem_os_pontos_da_curva_s_com_estimativa_do_passado_e_nulos_depois_de_hoje()
    {
        var r = KpisCalculo.Calcular(NovaObra(), [NovaEtapa(50m)], CustosDoCenario(), Hoje);

        Assert.Equal(
            new[] { D(2026, 8, 1), D(2026, 9, 1), D(2026, 10, 1), D(2026, 10, 20), D(2026, 11, 1), D(2026, 12, 1) },
            r.Pontos.Select(p => p.Mes).ToArray());
        Assert.Equal(new decimal?[] { 0m, 25.4m, 50m, 65.6m, 75.4m, 100m }, r.Pontos.Select(p => R1(p.Planejado)).ToArray());
        // Real estimado: 50% x fracao linear entre 01/08 e hoje (80 dias): 0, 31/80, 61/80, 1.
        Assert.Equal(new decimal?[] { 0m, 19.4m, 38.1m, 50m, null, null }, r.Pontos.Select(p => R1(p.Real)).ToArray());
        Assert.Equal(new decimal?[] { null, 0.76m, 0.76m, 0.76m, null, null }, r.Pontos.Select(p => R2(p.Spi)).ToArray());
        // AC acumulado ate o mes do ponto; de hoje em diante vale o total (60.000).
        Assert.Equal(
            new[] { 20_000m, 50_000m, 60_000m, 60_000m, 60_000m, 60_000m }, r.Pontos.Select(p => p.CustoRealAcumulado).ToArray());
        Assert.Equal(
            new decimal?[] { 0m, 19_375m, 38_125m, 50_000m, null, null }, r.Pontos.Select(p => p.ValorAgregado).ToArray());
        Assert.Equal(new decimal?[] { 0m, 0.39m, 0.64m, 0.83m, null, null }, r.Pontos.Select(p => R2(p.Cpi)).ToArray());
    }

    [Fact]
    public void Ponto_de_hoje_e_o_topo_batem_com_o_calculo_do_dashboard_admin()
    {
        var obra = NovaObra();
        var etapas = new[] { NovaEtapa(50m), NovaEtapa(20m, 50m, D(2026, 9, 1), D(2026, 11, 15)) };
        var custos = CustosDoCenario();

        var r = KpisCalculo.Calcular(obra, etapas, custos, Hoje);
        var dashboard = IndicadoresObraCalculo.Calcular(obra, etapas, custos.Sum(c => c.Valor), 0m, Hoje);
        var hoje = r.Pontos.Single(p => p.Mes == Hoje);

        Assert.Equal(dashboard.AvancoReal, r.AvancoReal);
        Assert.Equal(dashboard.AvancoPlanejado, r.AvancoPlanejado);
        Assert.Equal(dashboard.Spi, r.Spi);
        Assert.Equal(dashboard.ValorAgregado, r.ValorAgregado);
        Assert.Equal(dashboard.Cpi, r.Cpi);
        Assert.Equal(dashboard.DesvioProjetadoDias, r.DesvioPrazoDias);
        Assert.Equal(dashboard.AvancoReal, hoje.Real);
        Assert.Equal(dashboard.AvancoPlanejado, hoje.Planejado);
        Assert.Equal(dashboard.Spi, hoje.Spi);
        Assert.Equal(dashboard.ValorAgregado, hoje.ValorAgregado);
        Assert.Equal(dashboard.Cpi, hoje.Cpi);
        Assert.Equal(dashboard.CustoReal, hoje.CustoRealAcumulado);
    }

    [Fact]
    public void Spi_acima_de_1_cpi_acima_de_1_e_desvio_de_prazo_negativo()
    {
        // 80% hoje: SPI = 80 / 65,5738 = 1,22; EV = 80.000; AC = 50.000; CPI = 1,6; desvio de custo = -30.000.
        // Ritmo: 80 dias para 80% = 100 dias; previsto 122; adiantado 22 dias; fim projetado = 01/12 - 22 = 09/11/2026.
        var r = KpisCalculo.Calcular(
            NovaObra(), [NovaEtapa(80m)], [Custo(D(2026, 9, 1), 50_000m)], Hoje);

        Assert.Equal(1.22m, R2(r.Spi));
        Assert.Equal(80_000m, r.ValorAgregado);
        Assert.Equal(1.60m, R2(r.Cpi));
        Assert.Equal(-30_000m, r.DesvioCusto);
        Assert.Equal(-22, r.DesvioPrazoDias);
        Assert.Equal(D(2026, 11, 9), r.FimProjetado);
    }

    [Fact]
    public void Spi_e_cpi_abaixo_de_1_no_cenario_normal()
    {
        var r = KpisCalculo.Calcular(NovaObra(), [NovaEtapa(50m)], CustosDoCenario(), Hoje);

        Assert.True(r.Spi < 1m);
        Assert.True(r.Cpi < 1m);
        Assert.True(r.DesvioCusto > 0m);
        Assert.True(r.DesvioPrazoDias > 0);
    }

    [Fact]
    public void Sem_datas_previstas_na_obra_nem_nas_etapas_planejado_zero_spi_e_prazo_nulos_com_avisos()
    {
        var r = KpisCalculo.Calcular(
            NovaObra(comDatas: false), [NovaEtapa(40m, comDatas: false)], [Custo(D(2026, 9, 1), 10_000m)], Hoje);

        Assert.Equal(0m, r.AvancoPlanejado);
        Assert.Equal(40m, r.AvancoReal);
        Assert.Null(r.Spi);
        Assert.Null(r.InicioPrevisto);
        Assert.Null(r.FimPrevisto);
        Assert.Null(r.FimProjetado);
        Assert.Null(r.DesvioPrazoDias);
        Assert.Equal(40_000m, r.ValorAgregado);
        Assert.Equal(4.0m, R2(r.Cpi));
        Assert.Empty(r.Pontos);
        Assert.Contains(r.Avisos, a => a.Contains("início e fim previstos", StringComparison.Ordinal));
        Assert.Contains(r.Avisos, a => a.Contains("sem data prevista", StringComparison.Ordinal));
    }

    [Fact]
    public void Apenas_a_obra_sem_datas_deixa_so_o_prazo_nulo()
    {
        var r = KpisCalculo.Calcular(NovaObra(comDatas: false), [NovaEtapa(50m)], CustosDoCenario(), Hoje);

        Assert.Equal(0.76m, R2(r.Spi));
        Assert.Null(r.FimProjetado);
        Assert.Null(r.DesvioPrazoDias);
        Assert.Equal(6, r.Pontos.Count);
    }

    [Fact]
    public void Avanco_real_zero_zera_o_valor_agregado_anula_o_prazo_e_avisa()
    {
        var r = KpisCalculo.Calcular(NovaObra(), [NovaEtapa(0m)], [Custo(D(2026, 9, 1), 5_000m)], Hoje);

        Assert.Equal(0m, r.AvancoReal);
        Assert.Equal(0m, r.Spi);
        Assert.Equal(0m, r.ValorAgregado);
        Assert.Equal(0m, r.Cpi);
        Assert.Equal(5_000m, r.DesvioCusto);
        Assert.Null(r.DesvioPrazoDias);
        Assert.Null(r.FimProjetado);
        Assert.Contains(r.Avisos, a => a.StartsWith("Avanço real é 0%", StringComparison.Ordinal));
        Assert.DoesNotContain(r.Avisos, a => a.StartsWith("Nenhum custo", StringComparison.Ordinal));
    }

    [Fact]
    public void Custo_real_zero_deixa_o_cpi_nulo_no_topo_e_em_todos_os_pontos_e_avisa()
    {
        var r = KpisCalculo.Calcular(NovaObra(), [NovaEtapa(50m)], [], Hoje);

        Assert.Equal(0m, r.CustoReal);
        Assert.Null(r.Cpi);
        Assert.Equal(-50_000m, r.DesvioCusto);
        Assert.All(r.Pontos, p => Assert.Null(p.Cpi));
        Assert.All(r.Pontos, p => Assert.Equal(0m, p.CustoRealAcumulado));
        Assert.Contains(r.Avisos, a => a.StartsWith("Nenhum custo real", StringComparison.Ordinal));
    }

    [Fact]
    public void Obra_ainda_nao_iniciada_com_avanco_nao_projeta_o_prazo_e_avisa()
    {
        var r = KpisCalculo.Calcular(
            NovaObra(inicio: D(2026, 11, 1), fim: D(2027, 3, 1)), [NovaEtapa(10m)], [Custo(D(2026, 9, 1), 1_000m)], Hoje);

        Assert.Null(r.DesvioPrazoDias);
        Assert.Null(r.FimProjetado);
        Assert.Contains(r.Avisos, a => a.StartsWith("Não foi possível projetar", StringComparison.Ordinal));
    }

    [Fact]
    public void Desvio_de_prazo_zero_quando_o_ritmo_bate_com_o_previsto()
    {
        // 80 dias decorridos de 160 previstos (01/08 a 08/01/2027) com 50% = projecao 160 dias: desvio 0.
        var r = KpisCalculo.Calcular(
            NovaObra(fim: D(2027, 1, 8)), [NovaEtapa(50m)], [Custo(D(2026, 9, 1), 1_000m)], Hoje);

        Assert.Equal(0, r.DesvioPrazoDias);
        Assert.Equal(D(2027, 1, 8), r.FimProjetado);
    }

    [Fact]
    public void Obra_sem_etapas_tem_serie_vazia_zeros_e_aviso()
    {
        var r = KpisCalculo.Calcular(NovaObra(), [], [Custo(D(2026, 9, 1), 3_000m)], Hoje);

        Assert.Empty(r.Pontos);
        Assert.False(r.Truncado);
        Assert.Equal(0m, r.AvancoReal);
        Assert.Equal(0m, r.AvancoPlanejado);
        Assert.Null(r.Spi);
        Assert.Equal(0m, r.ValorAgregado);
        Assert.Equal(3_000m, r.CustoReal);
        Assert.Contains(r.Avisos, a => a.Contains("não tem etapas", StringComparison.Ordinal));
    }

    [Fact]
    public void Serie_com_buraco_de_custo_repete_o_acumulado_do_mes_sem_lancamento()
    {
        // Agosto 20.000, setembro sem lancamento, outubro 10.000.
        var r = KpisCalculo.Calcular(
            NovaObra(), [NovaEtapa(50m)], [Custo(D(2026, 8, 1), 20_000m), Custo(D(2026, 10, 1), 10_000m)], Hoje);

        Assert.Equal(
            new[] { 20_000m, 20_000m, 30_000m, 30_000m, 30_000m, 30_000m },
            r.Pontos.Select(p => p.CustoRealAcumulado).ToArray());
        // Ponto de 01/10: EV 38.125 / AC 30.000 = 1,27.
        Assert.Equal(1.27m, R2(r.Pontos[2].Cpi));
        Assert.Equal(1.67m, R2(r.Cpi));
    }

    [Fact]
    public void Competencias_do_mesmo_mes_somam_e_o_custo_de_competencia_futura_so_entra_do_ponto_de_hoje_em_diante()
    {
        var r = KpisCalculo.Calcular(
            NovaObra(),
            [NovaEtapa(50m)],
            [Custo(D(2026, 9, 1), 1_000m), Custo(D(2026, 9, 15), 2_000m), Custo(D(2026, 11, 1), 4_000m)],
            Hoje);

        Assert.Equal(7_000m, r.CustoReal);
        Assert.Equal(
            new[] { 0m, 3_000m, 3_000m, 7_000m, 7_000m, 7_000m }, r.Pontos.Select(p => p.CustoRealAcumulado).ToArray());
    }

    [Fact]
    public void Serie_acima_de_120_pontos_e_cortada_em_120_e_marca_truncado_sem_perder_os_totais()
    {
        var etapa = NovaEtapa(50m, inicio: D(2010, 1, 1), fim: D(2030, 1, 1), inicioReal: D(2010, 1, 1));
        var r = KpisCalculo.Calcular(
            NovaObra(inicio: D(2010, 1, 1), fim: D(2030, 1, 1)),
            [etapa],
            [Custo(D(2010, 3, 1), 100m), Custo(D(2015, 6, 1), 50m)],
            Hoje);

        Assert.True(r.Truncado);
        Assert.Equal(120, r.Pontos.Count);
        Assert.Equal(D(2010, 1, 1), r.Pontos[0].Mes);
        Assert.Equal(D(2019, 12, 1), r.Pontos[119].Mes);
        Assert.Equal(0m, r.Pontos[0].CustoRealAcumulado);
        Assert.Equal(100m, r.Pontos[2].CustoRealAcumulado);
        Assert.Equal(100m, r.Pontos[64].CustoRealAcumulado);
        Assert.Equal(150m, r.Pontos[65].CustoRealAcumulado);
        Assert.Equal(150m, r.CustoReal);
        Assert.Contains(r.Avisos, a => a.Contains("120", StringComparison.Ordinal));
    }

    [Fact]
    public void Valores_de_dinheiro_extremos_saturam_ou_viram_nulo_sem_estourar()
    {
        var maximo = KpisCalculo.Calcular(
            NovaObra(decimal.MaxValue),
            [NovaEtapa(100m)],
            [Custo(D(2026, 8, 1), decimal.MaxValue), Custo(D(2026, 9, 1), decimal.MaxValue)],
            Hoje);

        Assert.Equal(decimal.MaxValue, maximo.ValorAgregado);
        Assert.Equal(decimal.MaxValue, maximo.CustoReal);
        Assert.Equal(1m, maximo.Cpi);
        Assert.Equal(0m, maximo.DesvioCusto);
        Assert.NotEmpty(maximo.Pontos);

        // EV enorme sobre custo minusculo: a divisao estoura e o CPI vira null (n/d) em vez de 500.
        var minusculo = KpisCalculo.Calcular(
            NovaObra(decimal.MaxValue), [NovaEtapa(100m)], [Custo(D(2026, 9, 1), 0.0000000001m)], Hoje);
        Assert.Null(minusculo.Cpi);
        Assert.All(minusculo.Pontos.Where(p => p.Real is not null), p => Assert.Null(p.Cpi));

        // Custo muito negativo contra EV enorme: a diferenca satura.
        var negativo = KpisCalculo.Calcular(
            NovaObra(decimal.MaxValue), [NovaEtapa(100m)], [Custo(D(2026, 9, 1), decimal.MinValue)], Hoje);
        Assert.Equal(decimal.MinValue, negativo.DesvioCusto);
    }

    [Fact]
    public void Datas_nos_extremos_do_calendario_nao_estouram_e_a_projecao_fora_do_calendario_vira_nula()
    {
        var obra = NovaObra(inicio: DateOnly.MinValue, fim: DateOnly.MaxValue);
        var etapa = NovaEtapa(1m, inicio: DateOnly.MinValue, fim: DateOnly.MaxValue, inicioReal: DateOnly.MinValue);

        var r = KpisCalculo.Calcular(obra, [etapa], [Custo(DateOnly.MinValue, 10m), Custo(DateOnly.MaxValue, 20m)], Hoje);

        Assert.Equal(120, r.Pontos.Count);
        Assert.True(r.Truncado);
        Assert.Equal(DateOnly.MinValue, r.Pontos[0].Mes);
        Assert.Equal(30m, r.CustoReal);
        // 1% em quase 740 mil dias decorridos projeta alem de 9999: sem data projetada, sem desvio, com aviso.
        Assert.Null(r.FimProjetado);
        Assert.Null(r.DesvioPrazoDias);
        Assert.Contains(r.Avisos, a => a.StartsWith("Não foi possível projetar", StringComparison.Ordinal));
    }

    [Fact]
    public void Obra_que_comeca_em_9999_e_competencia_em_9999_nao_estouram()
    {
        var obra = NovaObra(inicio: D(9999, 12, 31), fim: D(9999, 12, 31));
        var etapa = NovaEtapa(50m, inicio: D(9999, 12, 1), fim: D(9999, 12, 31), inicioReal: D(9999, 12, 1));

        var r = KpisCalculo.Calcular(obra, [etapa], [Custo(D(9999, 12, 1), 5m)], Hoje);

        Assert.Null(r.DesvioPrazoDias);
        Assert.Null(r.FimProjetado);
        Assert.Equal(5m, r.CustoReal);
        Assert.NotNull(r.Pontos);
    }
}
