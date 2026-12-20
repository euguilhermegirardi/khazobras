using KhazObras.Application.Services;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>
/// Testes diretos de RentabilidadeCalculo (formulas PROVISORIAS de rentabilidade). Todos os numeros foram conferidos a mao.
/// Quando o engenheiro confirmar as formulas, e aqui (e em IndicadoresObraCalculoTests) que os valores esperados mudam.
/// </summary>
public sealed class RentabilidadeCalculoTests
{
    private static readonly DateOnly Hoje = new(2026, 10, 20);

    private static DateOnly D(int ano, int mes, int dia) => new(ano, mes, dia);

    private static Obra NovaObra(decimal contratado = 100_000m) =>
        new() { Id = Guid.NewGuid(), Nome = "Obra", ValorContratado = contratado, Status = ObraStatus.EmAndamento };

    private static Etapa NovaEtapa(decimal peso, decimal concluido) =>
        new() { Id = Guid.NewGuid(), Nome = "Etapa", PercentualPeso = peso, PercentualConcluido = concluido };

    private static CustoMes Custo(DateOnly mes, decimal valor) => new() { Competencia = mes, Valor = valor };

    private static MedidoMes Medido(DateOnly mes, decimal valor) => new() { Competencia = mes, Valor = valor };

    private static CustoCategoria Cat(ItemTipo tipo, decimal valor) => new() { Categoria = tipo, Valor = valor };

    private static RentabilidadeResultado Calcular(
        Obra? obra = null,
        Etapa[]? etapas = null,
        CustoCategoria[]? categorias = null,
        CustoMes[]? custos = null,
        MedidoMes[]? medidos = null,
        decimal faturado = 0m,
        decimal? recebido = null) =>
        RentabilidadeCalculo.Calcular(
            obra ?? NovaObra(),
            etapas ?? [NovaEtapa(100m, 70m)],
            categorias ?? [],
            custos ?? [],
            medidos ?? [],
            faturado,
            recebido,
            Hoje);

    [Fact]
    public void Formulas_continuam_marcadas_como_provisorias()
    {
        Assert.True(RentabilidadeCalculo.FormulasProvisorias);
        Assert.False(string.IsNullOrWhiteSpace(RentabilidadeCalculo.RotuloFormulasProvisorias));
        Assert.Equal(120, RentabilidadeCalculo.LimiteMeses);
    }

    /// <summary>
    /// Cenario A: contratado 100.000; avanco real 70 (peso 40 a 100% + peso 60 a 50%). Medido 50.000 (30.000 em ago + 20.000 em
    /// set); faturado 20.000; recebido 20.000. Custo 47.000 (MaoDeObra 15.000 em jun, Material 22.000 em ago, Equipamento 10.000
    /// em out).
    /// </summary>
    private static RentabilidadeResultado CenarioA() =>
        Calcular(
            etapas: [NovaEtapa(40m, 100m), NovaEtapa(60m, 50m)],
            categorias:
            [
                Cat(ItemTipo.MaoDeObra, 15_000m), Cat(ItemTipo.Material, 22_000m), Cat(ItemTipo.Equipamento, 10_000m)
            ],
            custos: [Custo(D(2026, 6, 1), 15_000m), Custo(D(2026, 8, 1), 22_000m), Custo(D(2026, 10, 1), 10_000m)],
            medidos: [Medido(D(2026, 8, 1), 30_000m), Medido(D(2026, 9, 1), 20_000m)],
            faturado: 20_000m,
            recebido: 20_000m);

    [Fact]
    public void Cenario_A_receita_custo_e_margem()
    {
        var r = CenarioA();

        Assert.Equal(100_000m, r.ValorContratado);
        Assert.Equal(50_000m, r.ValorMedido);
        Assert.Equal(20_000m, r.ValorFaturado);
        Assert.Equal(20_000m, r.ValorRecebido);
        Assert.Equal(50_000m, r.SaldoAMedir);
        Assert.Equal(47_000m, r.CustoReal);
        Assert.Equal(3_000m, r.MargemReais);
        Assert.Equal(6.0m, IndicadoresObraCalculo.Arredondar(r.MargemPercentual, 1));
        Assert.Equal(-27_000m, r.MargemDeCaixaReais);
        Assert.Empty(r.Avisos);
    }

    [Fact]
    public void Cenario_A_custo_por_categoria_com_percentuais()
    {
        var r = CenarioA();

        Assert.Equal(
            new[] { ItemTipo.MaoDeObra, ItemTipo.Material, ItemTipo.Equipamento },
            r.CustoPorCategoria.Select(c => c.Categoria).ToArray());
        // Do custo: 15/47 = 31,9; 22/47 = 46,8; 10/47 = 21,3. Da receita (medido 50.000): 30,0; 44,0; 20,0.
        Assert.Equal(
            new decimal?[] { 31.9m, 46.8m, 21.3m },
            r.CustoPorCategoria.Select(c => IndicadoresObraCalculo.Arredondar(c.PercentualDoCusto, 1)).ToArray());
        Assert.Equal(
            new decimal?[] { 30.0m, 44.0m, 20.0m },
            r.CustoPorCategoria.Select(c => IndicadoresObraCalculo.Arredondar(c.PercentualDaReceita, 1)).ToArray());
    }

    [Fact]
    public void Cenario_A_projecao_no_termino()
    {
        var r = CenarioA();

        Assert.Equal(70m, r.AvancoReal);
        // 47.000 / 70 x 100 = 67.142,857...; margem projetada 100.000 - 67.142,857 = 32.857,14 (32,9% do contratado).
        Assert.Equal(67_142.86m, IndicadoresObraCalculo.Arredondar(r.CustoEstimadoNoTermino, 2));
        Assert.Equal(32_857.14m, IndicadoresObraCalculo.Arredondar(r.MargemProjetadaReais, 2));
        Assert.Equal(32.9m, IndicadoresObraCalculo.Arredondar(r.MargemProjetadaPercentual, 1));
    }

    [Fact]
    public void Cenario_A_serie_mensal_preenche_o_mes_sem_movimento_e_acumula()
    {
        var r = CenarioA();

        Assert.False(r.Truncado);
        Assert.Equal(
            new[] { D(2026, 6, 1), D(2026, 7, 1), D(2026, 8, 1), D(2026, 9, 1), D(2026, 10, 1) },
            r.SerieMensal.Select(m => m.Mes).ToArray());
        Assert.Equal(new[] { 0m, 0m, 30_000m, 20_000m, 0m }, r.SerieMensal.Select(m => m.ReceitaMedida).ToArray());
        Assert.Equal(new[] { 15_000m, 0m, 22_000m, 0m, 10_000m }, r.SerieMensal.Select(m => m.CustoReal).ToArray());
        Assert.Equal(new[] { -15_000m, 0m, 8_000m, 20_000m, -10_000m }, r.SerieMensal.Select(m => m.Margem).ToArray());
        Assert.Equal(
            new[] { 0m, 0m, 30_000m, 50_000m, 50_000m }, r.SerieMensal.Select(m => m.ReceitaMedidaAcumulada).ToArray());
        Assert.Equal(
            new[] { 15_000m, 15_000m, 37_000m, 37_000m, 47_000m }, r.SerieMensal.Select(m => m.CustoRealAcumulado).ToArray());
        Assert.Equal(
            new[] { -15_000m, -15_000m, -7_000m, 13_000m, 3_000m }, r.SerieMensal.Select(m => m.MargemAcumulada).ToArray());

        // O ultimo acumulado fecha com os totais.
        var ultimo = r.SerieMensal[^1];
        Assert.Equal(r.ValorMedido, ultimo.ReceitaMedidaAcumulada);
        Assert.Equal(r.CustoReal, ultimo.CustoRealAcumulado);
        Assert.Equal(r.MargemReais, ultimo.MargemAcumulada);
    }

    [Fact]
    public void Margem_do_calculo_e_a_mesma_do_dashboard_admin()
    {
        var r = CenarioA();
        var ind = IndicadoresObraCalculo.Calcular(
            NovaObra(), [NovaEtapa(40m, 100m), NovaEtapa(60m, 50m)], 47_000m, 50_000m, Hoje);

        Assert.Equal(ind.MargemReais, r.MargemReais);
        Assert.Equal(ind.MargemPercentual, r.MargemPercentual);
        Assert.Equal(ind.AvancoReal, r.AvancoReal);
        Assert.Equal(ind.ValorAMedir, r.SaldoAMedir);
    }

    [Fact]
    public void Sem_nenhuma_medicao_nem_custo_zera_tudo_e_deixa_nulos_o_que_depende_de_divisao()
    {
        var r = Calcular();

        Assert.Equal(0m, r.ValorMedido);
        Assert.Equal(0m, r.CustoReal);
        Assert.Equal(0m, r.MargemReais);
        Assert.Null(r.MargemPercentual);
        Assert.Equal(100_000m, r.SaldoAMedir);
        Assert.Empty(r.SerieMensal);
        Assert.False(r.Truncado);
        Assert.All(r.CustoPorCategoria, c =>
        {
            Assert.Equal(0m, c.Valor);
            Assert.Null(c.PercentualDoCusto);
            Assert.Null(c.PercentualDaReceita);
        });
        Assert.Contains(r.Avisos, a => a.StartsWith("Nenhuma medição aprovada", StringComparison.Ordinal));
    }

    [Fact]
    public void So_custo_sem_medicao_da_margem_negativa_igual_ao_custo_e_percentual_nulo()
    {
        var r = Calcular(
            categorias: [Cat(ItemTipo.Material, 10_000m)],
            custos: [Custo(D(2026, 9, 1), 10_000m)]);

        Assert.Equal(0m, r.ValorMedido);
        Assert.Equal(-10_000m, r.MargemReais);
        Assert.Null(r.MargemPercentual);
        var material = r.CustoPorCategoria.Single(c => c.Categoria == ItemTipo.Material);
        Assert.Equal(100m, material.PercentualDoCusto);
        Assert.Null(material.PercentualDaReceita);
        Assert.Single(r.SerieMensal);
        Assert.Equal(-10_000m, r.SerieMensal[0].Margem);
    }

    [Fact]
    public void Margem_negativa_aparece_com_sinal_e_percentual_sobre_o_medido()
    {
        var r = Calcular(
            categorias: [Cat(ItemTipo.MaoDeObra, 12_500m)],
            custos: [Custo(D(2026, 9, 1), 12_500m)],
            medidos: [Medido(D(2026, 9, 1), 10_000m)]);

        Assert.Equal(-2_500m, r.MargemReais);
        Assert.Equal(-25.0m, IndicadoresObraCalculo.Arredondar(r.MargemPercentual, 1));
        Assert.Equal(125.0m, IndicadoresObraCalculo.Arredondar(r.CustoPorCategoria[0].PercentualDaReceita, 1));
    }

    [Fact]
    public void Recebido_nulo_deixa_a_margem_de_caixa_nula_e_avisa()
    {
        var r = Calcular(recebido: null, custos: [Custo(D(2026, 9, 1), 1_000m)]);

        Assert.Null(r.ValorRecebido);
        Assert.Null(r.MargemDeCaixaReais);
        Assert.Contains(r.Avisos, a => a.StartsWith("Nenhum pagamento registrado", StringComparison.Ordinal));
    }

    [Fact]
    public void Recebido_zero_nao_e_nulo_e_a_margem_de_caixa_e_menos_o_custo()
    {
        var r = Calcular(recebido: 0m, custos: [Custo(D(2026, 9, 1), 1_000m)]);

        Assert.Equal(0m, r.ValorRecebido);
        Assert.Equal(-1_000m, r.MargemDeCaixaReais);
        Assert.DoesNotContain(r.Avisos, a => a.StartsWith("Nenhum pagamento registrado", StringComparison.Ordinal));
    }

    [Fact]
    public void Avanco_zero_deixa_a_projecao_nula_e_avisa()
    {
        var r = Calcular(etapas: [NovaEtapa(100m, 0m)], custos: [Custo(D(2026, 9, 1), 5_000m)]);

        Assert.Equal(0m, r.AvancoReal);
        Assert.Null(r.CustoEstimadoNoTermino);
        Assert.Null(r.MargemProjetadaReais);
        Assert.Null(r.MargemProjetadaPercentual);
        Assert.Contains(r.Avisos, a => a.StartsWith("Avanço real é 0%", StringComparison.Ordinal));
    }

    [Fact]
    public void Obra_sem_etapas_tem_avanco_zero_e_projecao_nula()
    {
        var r = Calcular(etapas: []);

        Assert.Null(r.CustoEstimadoNoTermino);
    }

    [Fact]
    public void Avanco_baixo_calcula_a_projecao_mas_avisa_que_e_instavel()
    {
        var r = Calcular(etapas: [NovaEtapa(100m, 5m)], custos: [Custo(D(2026, 9, 1), 1_000m)]);

        // 1.000 / 5 x 100 = 20.000; margem projetada 100.000 - 20.000 = 80.000 (80,0%).
        Assert.Equal(20_000m, r.CustoEstimadoNoTermino);
        Assert.Equal(80_000m, r.MargemProjetadaReais);
        Assert.Equal(80.0m, IndicadoresObraCalculo.Arredondar(r.MargemProjetadaPercentual, 1));
        Assert.Contains(r.Avisos, a => a.StartsWith("Avanço real abaixo de 10%", StringComparison.Ordinal));
    }

    [Fact]
    public void Avanco_de_exatamente_10_por_cento_nao_gera_aviso_de_instabilidade()
    {
        var r = Calcular(etapas: [NovaEtapa(100m, 10m)], custos: [Custo(D(2026, 9, 1), 1_000m)]);

        Assert.Equal(10_000m, r.CustoEstimadoNoTermino);
        Assert.DoesNotContain(r.Avisos, a => a.StartsWith("Avanço real", StringComparison.Ordinal));
    }

    [Fact]
    public void Valor_contratado_zero_deixa_o_percentual_projetado_nulo_sem_dividir_por_zero()
    {
        var r = Calcular(obra: NovaObra(0m), custos: [Custo(D(2026, 9, 1), 700m)]);

        Assert.Equal(1_000m, r.CustoEstimadoNoTermino);
        Assert.Equal(-1_000m, r.MargemProjetadaReais);
        Assert.Null(r.MargemProjetadaPercentual);
    }

    [Fact]
    public void Serie_acima_de_120_meses_e_cortada_nos_primeiros_120_e_marca_truncado()
    {
        // 2010-01 a 2020-11 = 131 meses (preenchidos); saem os 120 primeiros (2010-01 a 2019-12).
        var r = Calcular(custos: [Custo(D(2010, 1, 1), 100m), Custo(D(2020, 11, 1), 50m)]);

        Assert.True(r.Truncado);
        Assert.Equal(120, r.SerieMensal.Count);
        Assert.Equal(D(2010, 1, 1), r.SerieMensal[0].Mes);
        Assert.Equal(D(2019, 12, 1), r.SerieMensal[^1].Mes);
        Assert.Equal(100m, r.SerieMensal[^1].CustoRealAcumulado);
        Assert.Equal(150m, r.CustoReal);
        Assert.Contains(r.Avisos, a => a.Contains("120 meses", StringComparison.Ordinal));
    }

    [Fact]
    public void Serie_com_exatamente_120_meses_nao_e_truncada()
    {
        // 2010-01 a 2019-12 = 120 meses.
        var r = Calcular(custos: [Custo(D(2010, 1, 1), 100m), Custo(D(2019, 12, 1), 50m)]);

        Assert.False(r.Truncado);
        Assert.Equal(120, r.SerieMensal.Count);
    }

    [Fact]
    public void Competencias_do_mesmo_mes_somam_na_serie()
    {
        var r = Calcular(
            custos: [Custo(D(2026, 9, 1), 100m), Custo(D(2026, 9, 15), 40m)],
            medidos: [Medido(D(2026, 9, 3), 300m)]);

        Assert.Single(r.SerieMensal);
        Assert.Equal(140m, r.SerieMensal[0].CustoReal);
        Assert.Equal(300m, r.SerieMensal[0].ReceitaMedida);
        Assert.Equal(160m, r.SerieMensal[0].Margem);
    }
}
