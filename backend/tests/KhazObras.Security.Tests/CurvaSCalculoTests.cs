using KhazObras.Application.Services;
using KhazObras.Domain.Entities;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>
/// Testes diretos de CurvaSCalculo (formulas PROVISORIAS da Curva S). Todos os numeros foram conferidos a mao.
/// "Hoje" = 2026-10-20 salvo quando o teste diz outra data. Quando o engenheiro confirmar a formula ou houver historico de
/// avanco (snapshots), e aqui que os valores esperados mudam.
/// </summary>
public sealed class CurvaSCalculoTests
{
    private static readonly DateOnly Hoje = new(2026, 10, 20);

    private static DateOnly D(int ano, int mes, int dia) => new(ano, mes, dia);

    private static Etapa NovaEtapa(
        decimal peso, decimal concluido, DateOnly? inicio = null, DateOnly? fim = null,
        DateOnly? inicioReal = null, DateOnly? fimReal = null) =>
        new()
        {
            Id = Guid.NewGuid(),
            Nome = "Etapa",
            PercentualPeso = peso,
            PercentualConcluido = concluido,
            DataInicioPrevista = inicio,
            DataFimPrevista = fim,
            DataInicioReal = inicioReal,
            DataFimReal = fimReal
        };

    private static decimal? R1(decimal? valor) => IndicadoresObraCalculo.Arredondar(valor, 1);

    private static decimal?[] Planejados(ResultadoCurvaS r) => r.Pontos.Select(p => R1(p.Planejado)).ToArray();

    private static decimal?[] Reais(ResultadoCurvaS r) => r.Pontos.Select(p => R1(p.Real)).ToArray();

    [Fact]
    public void Formulas_continuam_marcadas_como_provisorias()
    {
        Assert.True(CurvaSCalculo.FormulasProvisorias);
        Assert.False(string.IsNullOrWhiteSpace(CurvaSCalculo.RotuloFormulasProvisorias));
        Assert.Equal(120, CurvaSCalculo.LimitePontos);
    }

    [Fact]
    public void Obra_sem_etapas_nao_tem_pontos_nem_avancos_e_traz_aviso()
    {
        var r = CurvaSCalculo.Calcular([], Hoje);

        Assert.Empty(r.Pontos);
        Assert.Null(r.AvancoPlanejado);
        Assert.Null(r.AvancoReal);
        Assert.Equal(0, r.EtapasSemDatas);
        Assert.False(r.Truncado);
        Assert.Single(r.Avisos);
    }

    [Fact]
    public void Uma_etapa_em_andamento_planejado_linear_e_real_linear_ate_hoje_depois_nulo()
    {
        // Previsto 01/08 a 01/12 (122 dias); inicio real 01/08; 50% hoje (80 dias depois do inicio).
        var etapas = new[] { NovaEtapa(100m, 50m, D(2026, 8, 1), D(2026, 12, 1), inicioReal: D(2026, 8, 1)) };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Equal(
            new[] { D(2026, 8, 1), D(2026, 9, 1), D(2026, 10, 1), D(2026, 10, 20), D(2026, 11, 1), D(2026, 12, 1) },
            r.Pontos.Select(p => p.Data).ToArray());
        // 31/122, 61/122, 80/122, 92/122.
        Assert.Equal(new decimal?[] { 0m, 25.4m, 50.0m, 65.6m, 75.4m, 100m }, Planejados(r));
        // Real: 50 x 31/80, 50 x 61/80, 50 (hoje); depois de hoje null.
        Assert.Equal(new decimal?[] { 0m, 19.4m, 38.1m, 50.0m, null, null }, Reais(r));
        Assert.Equal(65.6m, R1(r.AvancoPlanejado));
        Assert.Equal(50.0m, R1(r.AvancoReal));
        Assert.False(r.Truncado);
        Assert.Equal(0, r.EtapasSemDatas);
    }

    [Fact]
    public void Duas_etapas_com_pesos_diferentes_ponderam_planejado_e_real()
    {
        // A (peso 30): concluida, previsto e real 01/08 a 01/09. B (peso 70): futura, previsto 01/10 a 01/11, 0%.
        var etapas = new[]
        {
            NovaEtapa(30m, 100m, D(2026, 8, 1), D(2026, 9, 1), D(2026, 8, 1), D(2026, 9, 1)),
            NovaEtapa(70m, 0m, D(2026, 10, 1), D(2026, 11, 1))
        };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Equal(
            new[] { D(2026, 8, 1), D(2026, 9, 1), D(2026, 10, 1), D(2026, 10, 20), D(2026, 11, 1) },
            r.Pontos.Select(p => p.Data).ToArray());
        // 10/20: 30 + 70 x 19/31 = 72,9.
        Assert.Equal(new decimal?[] { 0m, 30.0m, 30.0m, 72.9m, 100m }, Planejados(r));
        Assert.Equal(new decimal?[] { 0m, 30.0m, 30.0m, 30.0m, null }, Reais(r));
        Assert.Equal(72.9m, R1(r.AvancoPlanejado));
        Assert.Equal(30.0m, R1(r.AvancoReal));
    }

    [Fact]
    public void Etapa_concluida_sem_data_fim_real_usa_o_fim_previsto_e_hoje_fora_do_intervalo_nao_vira_ponto()
    {
        var etapas = new[] { NovaEtapa(1m, 100m, D(2026, 8, 1), D(2026, 9, 1), inicioReal: D(2026, 8, 1)) };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Equal(new[] { D(2026, 8, 1), D(2026, 9, 1) }, r.Pontos.Select(p => p.Data).ToArray());
        Assert.Equal(new decimal?[] { 0m, 100m }, Planejados(r));
        Assert.Equal(new decimal?[] { 0m, 100m }, Reais(r));
        // Hoje fora do intervalo: os avancos de topo continuam avaliados em hoje.
        Assert.Equal(100m, R1(r.AvancoPlanejado));
        Assert.Equal(100m, R1(r.AvancoReal));
        Assert.Equal(48.4m, R1(CurvaSCalculo.RealEtapaEm(etapas[0], D(2026, 8, 16), Hoje)));
    }

    [Fact]
    public void Etapa_futura_tem_planejado_e_real_nulo_porque_hoje_vem_antes_do_intervalo()
    {
        var etapas = new[] { NovaEtapa(1m, 0m, D(2026, 11, 1), D(2026, 12, 1)) };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Equal(new[] { D(2026, 11, 1), D(2026, 12, 1) }, r.Pontos.Select(p => p.Data).ToArray());
        Assert.Equal(new decimal?[] { 0m, 100m }, Planejados(r));
        Assert.Equal(new decimal?[] { null, null }, Reais(r));
        Assert.Equal(0m, R1(r.AvancoPlanejado));
        Assert.Equal(0m, R1(r.AvancoReal));
    }

    [Fact]
    public void Etapa_com_avanco_sem_inicio_real_comeca_na_data_prevista_de_inicio()
    {
        // Previsto 01/09 a 01/11 (61 dias), 30% e nenhuma data real: inicia em 01/09 e chega a 30% hoje (49 dias).
        var etapas = new[] { NovaEtapa(1m, 30m, D(2026, 9, 1), D(2026, 11, 1)) };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Equal(
            new[] { D(2026, 9, 1), D(2026, 10, 1), D(2026, 10, 20), D(2026, 11, 1) },
            r.Pontos.Select(p => p.Data).ToArray());
        Assert.Equal(new decimal?[] { 0m, 49.2m, 80.3m, 100m }, Planejados(r));
        Assert.Equal(new decimal?[] { 0m, 18.4m, 30.0m, null }, Reais(r));
        Assert.Equal(0, r.EtapasSemDatas);
    }

    [Fact]
    public void Etapa_sem_datas_fica_fora_do_planejado_e_o_real_dela_aparece_so_em_hoje_sem_pontos()
    {
        var etapas = new[] { NovaEtapa(10m, 40m) };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Empty(r.Pontos);
        Assert.Null(r.AvancoPlanejado);
        Assert.Equal(40m, R1(r.AvancoReal));
        Assert.Equal(1, r.EtapasSemDatas);
        Assert.True(r.Avisos.Count >= 2);
        Assert.Contains(r.Avisos, a => a.Contains("sem data prevista"));
    }

    [Fact]
    public void Etapa_com_avanco_e_sem_nenhuma_data_de_inicio_vira_degrau_em_hoje_e_bate_com_o_dashboard()
    {
        // A tem datas; B tem 60% e nenhuma data: antes de hoje vale 0, em hoje vale 60 (soma bate com o dashboard).
        var etapas = new[]
        {
            NovaEtapa(50m, 100m, D(2026, 8, 1), D(2026, 9, 1), D(2026, 8, 1), D(2026, 9, 1)),
            NovaEtapa(50m, 60m)
        };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Equal(1, r.EtapasSemDatas);
        // Planejado so da etapa A (B fora): 100.
        Assert.Equal(100m, R1(r.AvancoPlanejado));
        Assert.Equal(80.0m, R1(r.AvancoReal));
        Assert.Equal(R1(IndicadoresObraCalculo.AvancoRealBruto(etapas)), R1(r.AvancoReal));
        var emHoje = r.Pontos.SingleOrDefault(p => p.Data == Hoje);
        Assert.Null(emHoje); // hoje esta depois do fim previsto: sem ponto, mas o topo vale.
        Assert.Equal(50.0m, R1(r.Pontos[^1].Real)); // 01/09: so A (50 x 100%); B ainda 0.
    }

    [Fact]
    public void Peso_negativo_vale_zero_e_soma_de_pesos_zero_cai_na_media_simples()
    {
        var negativo = CurvaSCalculo.Calcular([NovaEtapa(-5m, 100m), NovaEtapa(10m, 0m)], Hoje);
        Assert.Equal(0m, R1(negativo.AvancoReal));

        var zero = CurvaSCalculo.Calcular([NovaEtapa(0m, 20m), NovaEtapa(0m, 60m)], Hoje);
        Assert.Equal(40m, R1(zero.AvancoReal));
        Assert.Contains(zero.Avisos, a => a.Contains("peso"));
    }

    [Fact]
    public void Teto_de_120_pontos_corta_o_fim_e_marca_truncado()
    {
        var etapas = new[] { NovaEtapa(1m, 10m, D(2010, 1, 1), D(2030, 1, 1)) };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Equal(120, r.Pontos.Count);
        Assert.True(r.Truncado);
        Assert.Equal(D(2010, 1, 1), r.Pontos[0].Data);
        Assert.Equal(D(2019, 12, 1), r.Pontos[^1].Data);
        Assert.Equal(r.Pontos.Select(p => p.Data).Order().ToArray(), r.Pontos.Select(p => p.Data).ToArray());
        Assert.Contains(r.Avisos, a => a.Contains("120"));
        // Os avancos de topo seguem valendo para hoje, mesmo com o ponto de hoje cortado.
        Assert.NotNull(r.AvancoReal);
    }

    [Fact]
    public void Exatamente_120_meses_nao_trunca()
    {
        var etapas = new[] { NovaEtapa(1m, 10m, D(2020, 1, 1), D(2029, 12, 1)) };

        var r = CurvaSCalculo.Calcular(etapas, D(2030, 6, 1));

        Assert.Equal(120, r.Pontos.Count);
        Assert.False(r.Truncado);
        Assert.Equal(D(2029, 12, 1), r.Pontos[^1].Data);
    }

    [Fact]
    public void Hoje_no_dia_1_nao_duplica_o_ponto()
    {
        var etapas = new[] { NovaEtapa(1m, 50m, D(2026, 9, 1), D(2026, 11, 1), inicioReal: D(2026, 9, 1)) };

        var r = CurvaSCalculo.Calcular(etapas, D(2026, 10, 1));

        Assert.Equal(
            new[] { D(2026, 9, 1), D(2026, 10, 1), D(2026, 11, 1) },
            r.Pontos.Select(p => p.Data).ToArray());
        Assert.Equal(new decimal?[] { 0m, 50.0m, null }, Reais(r));
    }

    [Fact]
    public void Data_prevista_fora_do_dia_1_fecha_o_intervalo_no_dia_1_do_mes_seguinte()
    {
        var etapas = new[] { NovaEtapa(1m, 0m, D(2026, 11, 10), D(2026, 12, 15)) };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Equal(
            new[] { D(2026, 11, 1), D(2026, 12, 1), D(2027, 1, 1) },
            r.Pontos.Select(p => p.Data).ToArray());
        Assert.Equal(100m, R1(r.Pontos[^1].Planejado));
    }

    [Fact]
    public void Etapa_so_com_datas_reais_monta_o_intervalo_sem_planejado()
    {
        var etapas = new[] { NovaEtapa(1m, 50m, inicioReal: D(2026, 9, 10)) };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        // Sem datas previstas o fim do intervalo vem da maior data real (10/09 -> 01/10); hoje (20/10) fica fora.
        Assert.Equal(new[] { D(2026, 9, 1), D(2026, 10, 1) }, r.Pontos.Select(p => p.Data).ToArray());
        Assert.All(r.Pontos, p => Assert.Null(p.Planejado));
        // Inicio real 10/09 ate hoje (40 dias): 01/10 = 50 x 21/40 = 26,25 -> 26,3.
        Assert.Equal(new decimal?[] { 0m, 26.3m }, Reais(r));
        Assert.Null(r.AvancoPlanejado);
        Assert.Equal(50m, R1(r.AvancoReal));
        Assert.Equal(1, r.EtapasSemDatas);
    }

    [Fact]
    public void Hoje_da_curva_bate_com_o_dashboard_mesmo_com_dados_inconsistentes()
    {
        var etapas = new[]
        {
            NovaEtapa(20m, 80m, D(2026, 5, 1), D(2026, 7, 1), D(2026, 5, 3), D(2026, 7, 9)), // fim real com 80%
            NovaEtapa(25m, 100m, D(2026, 6, 1), D(2026, 12, 1)),                              // 100% sem fim real, fim futuro
            NovaEtapa(15m, 35m, D(2026, 11, 1), D(2027, 1, 1), inicioReal: D(2026, 12, 1)),   // inicio real no futuro
            NovaEtapa(10m, 70m, D(2026, 9, 1), D(2026, 8, 1)),                                // datas previstas invertidas
            NovaEtapa(5m, 45m),                                                               // sem datas
            NovaEtapa(-3m, 90m, D(2026, 1, 1), D(2026, 2, 1)),                                // peso negativo
            NovaEtapa(25m, 0m, D(2026, 10, 1), D(2026, 11, 1))                                // nao iniciada
        };

        var r = CurvaSCalculo.Calcular(etapas, Hoje);

        Assert.Equal((decimal?)IndicadoresObraCalculo.AvancoRealBruto(etapas), r.AvancoReal);
        Assert.Equal((decimal?)IndicadoresObraCalculo.AvancoPlanejadoBruto(etapas, Hoje).Percentual, r.AvancoPlanejado);
        Assert.Equal(IndicadoresObraCalculo.AvancoRealBruto(etapas), CurvaSCalculo.RealEm(etapas, Hoje, Hoje));
        var emHoje = Assert.Single(r.Pontos, p => p.Data == Hoje);
        Assert.Equal(r.AvancoReal, emHoje.Real);
        Assert.Equal(r.AvancoPlanejado, emHoje.Planejado);
    }
}
