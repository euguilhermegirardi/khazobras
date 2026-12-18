using KhazObras.Application.Services;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>
/// Testes diretos de IndicadoresObraCalculo, a unica classe com as formulas PROVISORIAS de SPI/CPI/margem. Quando o engenheiro
/// confirmar as formulas, e aqui que os valores esperados mudam (junto com a classe). Todos os numeros foram conferidos a mao.
/// </summary>
public sealed class IndicadoresObraCalculoTests
{
    private static readonly DateOnly Hoje = new(2026, 10, 20);

    private static Etapa NovaEtapa(
        decimal peso, decimal concluido, DateOnly? inicio = null, DateOnly? fim = null, string status = "em_andamento") =>
        new()
        {
            Id = Guid.NewGuid(),
            Nome = "Etapa",
            PercentualPeso = peso,
            PercentualConcluido = concluido,
            DataInicioPrevista = inicio,
            DataFimPrevista = fim,
            Status = status
        };

    [Fact]
    public void Formulas_continuam_marcadas_como_provisorias_ate_o_engenheiro_confirmar()
    {
        Assert.True(IndicadoresObraCalculo.FormulasProvisorias);
        Assert.False(string.IsNullOrWhiteSpace(IndicadoresObraCalculo.RotuloFormulasProvisorias));
    }

    // ===== Avanco real =====

    [Fact]
    public void Avanco_real_e_ponderado_pelo_peso()
    {
        var etapas = new[] { NovaEtapa(40m, 100m), NovaEtapa(60m, 50m) };

        Assert.Equal(70m, IndicadoresObraCalculo.AvancoRealBruto(etapas));
    }

    [Fact]
    public void Avanco_real_sem_etapas_e_zero_e_peso_zero_cai_na_media_simples()
    {
        Assert.Equal(0m, IndicadoresObraCalculo.AvancoRealBruto([]));
        Assert.Equal(17.5m, IndicadoresObraCalculo.AvancoRealBruto([NovaEtapa(0m, 10m), NovaEtapa(0m, 25m)]));
    }

    [Fact]
    public void Dashboard_do_cliente_usa_a_mesma_formula_so_arredondando_em_uma_casa()
    {
        var etapas = new[] { NovaEtapa(1m, 10m), NovaEtapa(2m, 20m) };

        // (10 x 1 + 20 x 2) / 3 = 16,666...
        Assert.Equal(16.7m, DashboardClienteService.CalcularAvancoFisico(etapas));
        Assert.Equal(
            DashboardClienteService.CalcularAvancoFisico(etapas),
            IndicadoresObraCalculo.Arredondar(IndicadoresObraCalculo.AvancoRealBruto(etapas), 1));
    }

    // ===== Fracao planejada: datas dentro e fora da janela =====

    [Theory]
    [InlineData("2026-10-09", 0.0)] // antes do inicio
    [InlineData("2026-10-10", 0.0)] // no dia do inicio
    [InlineData("2026-10-15", 0.25)] // 5 de 20 dias
    [InlineData("2026-10-20", 0.5)] // 10 de 20 dias
    [InlineData("2026-10-30", 1.0)] // no dia do fim
    [InlineData("2026-11-15", 1.0)] // depois do fim
    public void Fracao_planejada_e_linear_entre_inicio_e_fim_e_limitada_a_0_e_1(string hoje, double esperado)
    {
        var fracao = IndicadoresObraCalculo.FracaoPlanejada(
            new DateOnly(2026, 10, 10), new DateOnly(2026, 10, 30), DateOnly.Parse(hoje));

        Assert.Equal((decimal)esperado, fracao);
    }

    [Fact]
    public void Fracao_planejada_com_datas_invertidas_ou_iguais_nao_divide_por_zero()
    {
        var dia = new DateOnly(2026, 10, 10);

        Assert.Equal(1m, IndicadoresObraCalculo.FracaoPlanejada(dia, dia, dia));
        Assert.Equal(0m, IndicadoresObraCalculo.FracaoPlanejada(dia, dia, dia.AddDays(-1)));
        // fim antes do inicio: antes do inicio = 0; a partir do inicio = 1.
        Assert.Equal(0m, IndicadoresObraCalculo.FracaoPlanejada(dia, dia.AddDays(-5), dia.AddDays(-1)));
        Assert.Equal(1m, IndicadoresObraCalculo.FracaoPlanejada(dia, dia.AddDays(-5), dia));
    }

    [Fact]
    public void Avanco_planejado_pondera_pelo_peso_e_deixa_etapas_sem_datas_de_fora()
    {
        var etapas = new[]
        {
            // Concluida no calendario: 100%, peso 40.
            NovaEtapa(40m, 100m, new DateOnly(2026, 2, 1), new DateOnly(2026, 3, 15)),
            // 2 de 12 dias = 1/6, peso 60.
            NovaEtapa(60m, 50m, new DateOnly(2026, 10, 18), new DateOnly(2026, 10, 30)),
            // So o inicio: fora do calculo.
            NovaEtapa(30m, 0m, new DateOnly(2026, 11, 1), null),
            // Sem nenhuma data: fora do calculo.
            NovaEtapa(30m, 0m)
        };

        var (percentual, semDatas) = IndicadoresObraCalculo.AvancoPlanejadoBruto(etapas, Hoje);

        // (100 x 40 + (100/6) x 60) / 100 = 50
        Assert.Equal(50m, IndicadoresObraCalculo.Arredondar(percentual, 6));
        Assert.Equal(2, semDatas);
    }

    [Fact]
    public void Avanco_planejado_sem_nenhuma_etapa_com_datas_e_zero()
    {
        var (percentual, semDatas) = IndicadoresObraCalculo.AvancoPlanejadoBruto([NovaEtapa(10m, 5m)], Hoje);

        Assert.Equal(0m, percentual);
        Assert.Equal(1, semDatas);
        Assert.Equal((0m, 0), IndicadoresObraCalculo.AvancoPlanejadoBruto([], Hoje));
    }

    [Fact]
    public void Avanco_planejado_com_pesos_zerados_cai_na_media_simples_das_etapas_com_datas()
    {
        var etapas = new[]
        {
            NovaEtapa(0m, 0m, new DateOnly(2026, 2, 1), new DateOnly(2026, 3, 15)), // 100%
            NovaEtapa(0m, 0m, new DateOnly(2026, 11, 1), new DateOnly(2026, 12, 1)) // 0%
        };

        Assert.Equal(50m, IndicadoresObraCalculo.AvancoPlanejadoBruto(etapas, Hoje).Percentual);
    }

    // ===== SPI, EV, CPI =====

    [Fact]
    public void Spi_e_real_sobre_planejado_e_nulo_quando_o_planejado_e_zero()
    {
        Assert.Equal(1.4m, IndicadoresObraCalculo.Spi(70m, 50m));
        Assert.Equal(0.5m, IndicadoresObraCalculo.Spi(25m, 50m));
        Assert.Null(IndicadoresObraCalculo.Spi(30m, 0m));
        Assert.Equal(0m, IndicadoresObraCalculo.Spi(0m, 50m));
    }

    [Fact]
    public void Valor_agregado_e_o_avanco_real_vezes_o_contratado_e_cpi_e_nulo_sem_custo()
    {
        var ev = IndicadoresObraCalculo.ValorAgregado(70m, 100_000m);

        Assert.Equal(70_000m, ev);
        // 70.000 / 30.000 = 2,3333... -> 2,33 na borda.
        Assert.Equal(2.33m, IndicadoresObraCalculo.Arredondar(IndicadoresObraCalculo.Cpi(ev, 30_000m), 2));
        Assert.Equal(0.5m, IndicadoresObraCalculo.Cpi(15_000m, 30_000m));
        Assert.Null(IndicadoresObraCalculo.Cpi(ev, 0m));
        Assert.Equal(0m, IndicadoresObraCalculo.Cpi(0m, 10m));
    }

    // ===== Margem =====

    [Fact]
    public void Margem_e_medido_menos_custo_real_e_pode_ser_negativa()
    {
        Assert.Equal(20_000m, IndicadoresObraCalculo.MargemReais(50_000m, 30_000m));
        Assert.Equal(40m, IndicadoresObraCalculo.MargemPercentual(50_000m, 30_000m));
        Assert.Equal(-15_000m, IndicadoresObraCalculo.MargemReais(10_000m, 25_000m));
        Assert.Equal(-150m, IndicadoresObraCalculo.MargemPercentual(10_000m, 25_000m));
    }

    [Fact]
    public void Margem_percentual_e_nula_sem_medicao_mas_a_margem_em_reais_segue_negativa()
    {
        Assert.Null(IndicadoresObraCalculo.MargemPercentual(0m, 5_000m));
        Assert.Equal(-5_000m, IndicadoresObraCalculo.MargemReais(0m, 5_000m));
    }

    // ===== Prazo =====

    [Fact]
    public void Dias_restantes_e_atraso_seguem_a_data_de_hoje_e_o_status()
    {
        Assert.Equal(72, IndicadoresObraCalculo.DiasRestantes(new DateOnly(2026, 12, 31), Hoje));
        Assert.Equal(-5, IndicadoresObraCalculo.DiasRestantes(new DateOnly(2026, 10, 15), Hoje));
        Assert.Equal(0, IndicadoresObraCalculo.DiasRestantes(Hoje, Hoje));
        Assert.Null(IndicadoresObraCalculo.DiasRestantes(null, Hoje));

        Assert.Equal(5, IndicadoresObraCalculo.AtrasoDias(new DateOnly(2026, 10, 15), Hoje, ObraStatus.EmAndamento));
        Assert.Equal(0, IndicadoresObraCalculo.AtrasoDias(new DateOnly(2026, 10, 15), Hoje, ObraStatus.Concluida));
        Assert.Equal(0, IndicadoresObraCalculo.AtrasoDias(Hoje, Hoje, ObraStatus.EmAndamento));
        Assert.Equal(0, IndicadoresObraCalculo.AtrasoDias(null, Hoje, ObraStatus.EmAndamento));
    }

    [Fact]
    public void Desvio_projetado_usa_o_ritmo_atual_e_arredonda_para_dia_inteiro()
    {
        // 283 dias decorridos (10/01 a 20/10) com 70% feito: 283 / 0,7 = 404,29 dias; previstos 355 (10/01 a 31/12) -> +49.
        Assert.Equal(
            49,
            IndicadoresObraCalculo.DesvioProjetadoDias(new DateOnly(2026, 1, 10), new DateOnly(2026, 12, 31), Hoje, 70m));
    }

    [Fact]
    public void Desvio_projetado_e_nulo_quando_nao_da_para_projetar()
    {
        var inicio = new DateOnly(2026, 1, 10);
        var previsao = new DateOnly(2026, 12, 31);

        Assert.Null(IndicadoresObraCalculo.DesvioProjetadoDias(null, previsao, Hoje, 70m));
        Assert.Null(IndicadoresObraCalculo.DesvioProjetadoDias(inicio, null, Hoje, 70m));
        Assert.Null(IndicadoresObraCalculo.DesvioProjetadoDias(inicio, previsao, Hoje, 0m));
        // Obra que ainda nao comecou e previsao antes do inicio.
        Assert.Null(IndicadoresObraCalculo.DesvioProjetadoDias(new DateOnly(2026, 11, 1), previsao, Hoje, 10m));
        Assert.Null(IndicadoresObraCalculo.DesvioProjetadoDias(inicio, inicio, Hoje, 10m));
    }

    [Fact]
    public void Desvio_projetado_com_avanco_minusculo_fica_limitado()
    {
        var desvio = IndicadoresObraCalculo.DesvioProjetadoDias(
            new DateOnly(2020, 1, 1), new DateOnly(2030, 1, 1), Hoje, 0.0000001m);

        Assert.Equal(36_500, desvio);
    }

    // ===== Etapa atrasada =====

    [Fact]
    public void Etapa_atrasada_e_a_nao_concluida_com_fim_previsto_no_passado()
    {
        var passado = new DateOnly(2026, 10, 10);

        Assert.True(IndicadoresObraCalculo.EtapaAtrasada(NovaEtapa(10m, 30m, fim: passado), Hoje));
        Assert.False(IndicadoresObraCalculo.EtapaAtrasada(NovaEtapa(10m, 100m, fim: passado), Hoje));
        Assert.False(IndicadoresObraCalculo.EtapaAtrasada(NovaEtapa(10m, 30m, fim: passado, status: "concluida"), Hoje));
        Assert.False(IndicadoresObraCalculo.EtapaAtrasada(NovaEtapa(10m, 30m, fim: Hoje), Hoje));
        Assert.False(IndicadoresObraCalculo.EtapaAtrasada(NovaEtapa(10m, 30m), Hoje));
    }

    // ===== Calcular (tudo junto) =====

    [Fact]
    public void Calcular_obra_sem_nada_devolve_zeros_e_indicadores_nulos_sem_dividir_por_zero()
    {
        var obra = new Obra { Id = Guid.NewGuid(), ValorContratado = 80_000m, Status = ObraStatus.EmAndamento };

        var ind = IndicadoresObraCalculo.Calcular(obra, [], 0m, 0m, Hoje);

        Assert.Equal(0m, ind.AvancoReal);
        Assert.Equal(0m, ind.AvancoPlanejado);
        Assert.Null(ind.Spi);
        Assert.Null(ind.Cpi);
        Assert.Null(ind.MargemPercentual);
        Assert.Equal(0m, ind.MargemReais);
        Assert.Equal(80_000m, ind.ValorAMedir);
        Assert.Null(ind.DiasRestantes);
        Assert.Equal(0, ind.AtrasoDias);
        Assert.Null(ind.DesvioProjetadoDias);
    }

    // ===== Serie mensal =====

    [Fact]
    public void Serie_mensal_preenche_com_zero_os_meses_sem_dado_e_acumula()
    {
        var custos = new[]
        {
            new CustoMes { Competencia = new DateOnly(2026, 7, 1), Valor = 25_000m },
            new CustoMes { Competencia = new DateOnly(2026, 10, 1), Valor = 5_000m }
        };
        var medidos = new[]
        {
            new MedidoMes { Competencia = new DateOnly(2026, 8, 1), Valor = 30_000m },
            new MedidoMes { Competencia = new DateOnly(2026, 10, 1), Valor = 20_000m }
        };

        var serie = IndicadoresObraCalculo.SerieMensal(custos, medidos);

        Assert.Equal(
            new[] { "2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01" },
            serie.Select(p => p.Competencia.ToString("yyyy-MM-dd")).ToArray());
        Assert.Equal(new[] { 25_000m, 0m, 0m, 5_000m }, serie.Select(p => p.Custo).ToArray());
        Assert.Equal(new[] { 0m, 30_000m, 0m, 20_000m }, serie.Select(p => p.Medido).ToArray());
        Assert.Equal(new[] { 25_000m, 25_000m, 25_000m, 30_000m }, serie.Select(p => p.CustoAcumulado).ToArray());
        Assert.Equal(new[] { 0m, 30_000m, 30_000m, 50_000m }, serie.Select(p => p.MedidoAcumulado).ToArray());
    }

    [Fact]
    public void Serie_mensal_soma_competencias_do_mesmo_mes_atravessa_o_ano_e_vazia_nao_tem_pontos()
    {
        var custos = new[]
        {
            new CustoMes { Competencia = new DateOnly(2026, 11, 1), Valor = 100m },
            new CustoMes { Competencia = new DateOnly(2026, 11, 20), Valor = 50m },
            new CustoMes { Competencia = new DateOnly(2027, 2, 1), Valor = 10m }
        };

        var serie = IndicadoresObraCalculo.SerieMensal(custos, []);

        Assert.Equal(
            new[] { "2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01" },
            serie.Select(p => p.Competencia.ToString("yyyy-MM-dd")).ToArray());
        Assert.Equal(150m, serie[0].Custo);
        Assert.Equal(160m, serie[3].CustoAcumulado);
        Assert.Empty(IndicadoresObraCalculo.SerieMensal([], []));
    }

    [Fact]
    public void Serie_mensal_com_intervalo_absurdo_nao_preenche_os_meses_vazios()
    {
        var medidos = new[]
        {
            new MedidoMes { Competencia = new DateOnly(1990, 1, 1), Valor = 1m },
            new MedidoMes { Competencia = new DateOnly(2026, 1, 1), Valor = 2m }
        };

        var serie = IndicadoresObraCalculo.SerieMensal([], medidos);

        Assert.Equal(2, serie.Count);
        Assert.Equal(3m, serie[1].MedidoAcumulado);
    }

    // ===== Arredondamento =====

    [Fact]
    public void Arredondamento_afasta_de_zero_na_metade()
    {
        Assert.Equal(2.35m, IndicadoresObraCalculo.Arredondar(2.345m, 2));
        Assert.Equal(-2.35m, IndicadoresObraCalculo.Arredondar(-2.345m, 2));
        Assert.Equal(16.7m, IndicadoresObraCalculo.Arredondar(16.666666m, 1));
        Assert.Null(IndicadoresObraCalculo.Arredondar((decimal?)null, 2));
    }
}
