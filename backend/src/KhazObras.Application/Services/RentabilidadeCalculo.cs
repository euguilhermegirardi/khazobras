using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Application.Services;

/// <summary>Custo de uma categoria com seus percentuais (SEM arredondar). Null onde o divisor for 0.</summary>
public sealed record CategoriaRentabilidade(
    ItemTipo Categoria, decimal Valor, decimal? PercentualDoCusto, decimal? PercentualDaReceita);

/// <summary>Um mes da serie de rentabilidade (SEM arredondar). Mes sem movimento = 0.</summary>
public sealed record MesRentabilidade(
    DateOnly Mes,
    decimal ReceitaMedida,
    decimal CustoReal,
    decimal Margem,
    decimal ReceitaMedidaAcumulada,
    decimal CustoRealAcumulado,
    decimal MargemAcumulada);

/// <summary>Resultado do calculo de rentabilidade de uma obra. Valores SEM arredondar (arredonda-se so na borda, no DTO).</summary>
public sealed record RentabilidadeResultado(
    decimal ValorContratado,
    decimal ValorMedido,
    decimal ValorFaturado,
    decimal? ValorRecebido,
    decimal SaldoAMedir,
    decimal CustoReal,
    IReadOnlyList<CategoriaRentabilidade> CustoPorCategoria,
    decimal MargemReais,
    decimal? MargemPercentual,
    decimal? MargemDeCaixaReais,
    decimal AvancoReal,
    decimal? CustoEstimadoNoTermino,
    decimal? MargemProjetadaReais,
    decimal? MargemProjetadaPercentual,
    IReadOnlyList<MesRentabilidade> SerieMensal,
    bool Truncado,
    IReadOnlyList<string> Avisos);

/// <summary>
/// Calculo PURO da rentabilidade de uma obra (so Admin/Master: custo real e margem). Sem banco e sem relogio. Reaproveita
/// <see cref="IndicadoresObraCalculo"/> (margem, avanco real, serie mensal): nenhuma formula duplicada, e por isso o
/// medido, o custo e a margem batem com o dashboard admin e o comparativo.
///
/// *** FORMULAS PROVISORIAS *** Valem as mesmas do dashboard admin (margem sobre o medido) mais a projecao no termino,
/// ainda nao confirmada com o engenheiro. Ao confirmar, troque aqui e em <see cref="IndicadoresObraCalculo"/>.
/// Nada e arredondado aqui.
/// </summary>
public static class RentabilidadeCalculo
{
    public const bool FormulasProvisorias = true;

    public const string RotuloFormulasProvisorias =
        "Fórmulas provisórias: margem (medido − custo real, sobre o medido) e projeção no término " +
        "(custo real ÷ avanço real) ainda não foram confirmadas com o engenheiro.";

    /// <summary>Maximo de meses na serie; acima disso saem os primeiros e <c>Truncado = true</c>.</summary>
    public const int LimiteMeses = 120;

    /// <summary>Abaixo deste avanco real (%) a projecao no termino e instavel.</summary>
    public const decimal AvancoMinimoEstavel = 10m;

    public static RentabilidadeResultado Calcular(
        Obra obra,
        IReadOnlyCollection<Etapa> etapas,
        IReadOnlyCollection<CustoCategoria> custoPorCategoria,
        IReadOnlyCollection<CustoMes> custoPorMes,
        IReadOnlyCollection<MedidoMes> medidoPorMes,
        decimal valorFaturado,
        decimal? valorRecebido,
        DateOnly hoje)
    {
        var custoReal = custoPorMes.Sum(m => m.Valor);
        var valorMedido = medidoPorMes.Sum(m => m.Valor);
        var ind = IndicadoresObraCalculo.Calcular(obra, etapas, custoReal, valorMedido, hoje);

        var categorias = Enum.GetValues<ItemTipo>()
            .Select(tipo =>
            {
                var valor = custoPorCategoria.Where(c => c.Categoria == tipo).Sum(c => c.Valor);
                return new CategoriaRentabilidade(
                    tipo,
                    valor,
                    custoReal == 0m ? null : valor / custoReal * 100m,
                    valorMedido == 0m ? null : valor / valorMedido * 100m);
            })
            .ToList();

        // Projecao (provisoria): ritmo de custo constante ate o fim. Sem avanco nao ha base.
        decimal? custoEstimado = ind.AvancoReal > 0m ? custoReal / ind.AvancoReal * 100m : null;
        decimal? margemProjetada = custoEstimado is { } ce ? obra.ValorContratado - ce : null;
        decimal? margemProjetadaPercentual =
            margemProjetada is { } mp && obra.ValorContratado != 0m ? mp / obra.ValorContratado * 100m : null;

        var serieCompleta = IndicadoresObraCalculo.SerieMensal(custoPorMes, medidoPorMes);
        var truncado = serieCompleta.Count > LimiteMeses;
        var serie = serieCompleta
            .Take(LimiteMeses)
            .Select(p => new MesRentabilidade(
                p.Competencia,
                p.Medido,
                p.Custo,
                p.Medido - p.Custo,
                p.MedidoAcumulado,
                p.CustoAcumulado,
                p.MedidoAcumulado - p.CustoAcumulado))
            .ToList();

        var avisos = new List<string>();
        if (valorMedido == 0m)
        {
            avisos.Add("Nenhuma medição aprovada: margem percentual e percentual do custo sobre a receita indisponíveis.");
        }

        if (valorRecebido is null)
        {
            avisos.Add("Nenhum pagamento registrado nos contratos: valor recebido e margem de caixa indisponíveis.");
        }

        if (ind.AvancoReal <= 0m)
        {
            avisos.Add("Avanço real é 0%: a projeção no término não pode ser calculada.");
        }
        else if (ind.AvancoReal < AvancoMinimoEstavel)
        {
            avisos.Add("Avanço real abaixo de 10%: a projeção no término é instável e muda muito a cada lançamento.");
        }

        if (truncado)
        {
            avisos.Add($"A série mensal foi limitada aos primeiros {LimiteMeses} meses com dado.");
        }

        return new RentabilidadeResultado(
            obra.ValorContratado,
            valorMedido,
            valorFaturado,
            valorRecebido,
            ind.ValorAMedir,
            custoReal,
            categorias,
            ind.MargemReais,
            ind.MargemPercentual,
            valorRecebido is { } r ? r - custoReal : null,
            ind.AvancoReal,
            custoEstimado,
            margemProjetada,
            margemProjetadaPercentual,
            serie,
            truncado,
            avisos);
    }
}
