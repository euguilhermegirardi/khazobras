using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

/// <summary>
/// Um ponto da serie de KPIs SEM arredondar. Mes = dia 1 de cada mes, ou a data de hoje no ponto de hoje. Real, Spi,
/// ValorAgregado e Cpi sao null depois de hoje; Planejado e null se nenhuma etapa tem as duas datas previstas.
/// </summary>
public sealed record PontoKpis(
    DateOnly Mes,
    decimal? Planejado,
    decimal? Real,
    decimal? Spi,
    decimal CustoRealAcumulado,
    decimal? ValorAgregado,
    decimal? Cpi);

/// <summary>Resultado do calculo dos KPIs de uma obra. Valores SEM arredondar (arredonda-se so na borda, no servico).</summary>
public sealed record ResultadoKpis(
    DateOnly Hoje,
    decimal AvancoPlanejado,
    decimal AvancoReal,
    decimal? Spi,
    decimal ValorContratado,
    decimal ValorAgregado,
    decimal CustoReal,
    decimal? Cpi,
    decimal DesvioCusto,
    DateOnly? InicioPrevisto,
    DateOnly? FimPrevisto,
    DateOnly? FimProjetado,
    int? DesvioPrazoDias,
    IReadOnlyList<PontoKpis> Pontos,
    bool Truncado,
    IReadOnlyList<string> Avisos);

/// <summary>
/// Calculo PURO dos KPIs da obra (SPEC secao 6, item 19; exclusivo do admin: tem custo real). Sem banco e sem relogio
/// ("hoje" entra por parametro). NAO duplica formula: SPI, CPI, EV, avanco real e planejado e o desvio de prazo vem de
/// <see cref="IndicadoresObraCalculo"/> (os mesmos do dashboard admin) e a serie mensal reaproveita os pontos de
/// <see cref="CurvaSCalculo"/>. Por isso o ponto de HOJE bate com o dashboard admin por construcao.
///
/// *** FORMULAS PROVISORIAS *** Ainda nao confirmadas com o engenheiro. Ao confirmar, troque nas classes de origem.
///
/// Prazo: SPI = real / planejado (null se planejado = 0); desvioPontos = real - planejado. Projecao linear do fim, sem
/// arredondar: duracaoProjetada = (hoje - inicioPrevisto) / (avancoReal / 100); fimProjetado = inicioPrevisto + duracaoProjetada;
/// desvioPrazoDias = fimProjetado - fimPrevisto (positivo = atraso), arredondado para dia inteiro e limitado a +-36500.
/// Null sem inicio ou fim previstos da obra, com avanco real 0, obra ainda nao iniciada (inicio &gt;= hoje) ou fim previsto
/// &lt;= inicio. Quando a projecao sairia do calendario (alem de 9999) tambem e null.
/// Custo: EV = avanco real x contratado; AC = soma dos lancamentos do financeiro; CPI = EV / AC (null se AC = 0);
/// desvioCusto = AC - EV (positivo = custo acima do previsto para o avanco).
/// Serie: pontos da Curva S (dia 1 de cada mes + hoje, ate 120). O avanco REAL do passado e ESTIMADO (sem historico de avanco);
/// so o ponto de hoje e exato. EV do ponto = real do ponto x contratado. AC do ponto = lancamentos com mes de competencia
/// ate o mes do ponto; do ponto de hoje em diante (d &gt;= hoje) vale o custo real total, o mesmo do dashboard.
/// Tudo e protegido contra estouro de decimal e datas 0001/9999: divisao que estoura vira null; soma e diferenca de dinheiro
/// saturam em decimal.MaxValue/MinValue.
/// </summary>
public static class KpisCalculo
{
    public const bool FormulasProvisorias = true;

    public const string RotuloFormulasProvisorias =
        "Fórmulas provisórias, ainda não confirmadas com o engenheiro: SPI = avanço real ÷ planejado; CPI = valor agregado " +
        "(avanço real × contratado) ÷ custo real. O sistema não guarda o histórico de avanço: a evolução mensal do passado " +
        "(avanço real, valor agregado, SPI e CPI) é uma ESTIMATIVA; só o ponto de hoje é exato e bate com o dashboard. " +
        "Indicadores de qualidade (não conformidades, acidentes, checklists) ainda não existem no sistema.";

    /// <summary>Teto de pontos da serie (o mesmo da Curva S); acima disso o fim e cortado e <c>Truncado</c> = true.</summary>
    public const int LimitePontos = CurvaSCalculo.LimitePontos;

    public static ResultadoKpis Calcular(
        Obra obra, IReadOnlyCollection<Etapa> etapas, IReadOnlyCollection<CustoMes> custoPorMes, DateOnly hoje)
    {
        var curva = CurvaSCalculo.Calcular(etapas, hoje);

        var real = IndicadoresObraCalculo.AvancoRealBruto(etapas);
        var planejado = IndicadoresObraCalculo.AvancoPlanejadoBruto(etapas, hoje).Percentual;
        var spi = Seguro(() => IndicadoresObraCalculo.Spi(real, planejado));
        var ev = IndicadoresObraCalculo.ValorAgregado(real, obra.ValorContratado);
        var custoReal = Somar(custoPorMes.Select(c => c.Valor));
        var cpi = Seguro(() => IndicadoresObraCalculo.Cpi(ev, custoReal));
        var desvioCusto = Subtrair(custoReal, ev);

        var desvioDias = DesvioPrazo(obra, hoje, real);
        DateOnly? fimProjetado = null;
        if (desvioDias is { } dias && obra.DataPrevisaoTermino is { } fimPrevisto)
        {
            var numeroDoDia = (long)fimPrevisto.DayNumber + dias;
            if (numeroDoDia >= DateOnly.MinValue.DayNumber && numeroDoDia <= DateOnly.MaxValue.DayNumber)
            {
                fimProjetado = DateOnly.FromDayNumber((int)numeroDoDia);
            }
            else
            {
                desvioDias = null;
            }
        }

        var pontos = curva.Pontos
            .Select(p => MontarPonto(p, obra.ValorContratado, custoPorMes, custoReal, hoje))
            .ToList();

        var avisos = new List<string>(curva.Avisos);
        if (obra.DataInicio is null || obra.DataPrevisaoTermino is null)
        {
            avisos.Add("A obra não tem início e fim previstos cadastrados: o fim projetado e o desvio de prazo ficam indisponíveis.");
        }
        else if (real > 0m && desvioDias is null)
        {
            avisos.Add(
                "Não foi possível projetar o fim da obra (obra ainda não iniciada, fim previsto não posterior ao início " +
                "ou projeção fora do calendário).");
        }

        if (real == 0m)
        {
            avisos.Add("Avanço real é 0%: o fim projetado e o desvio de prazo não podem ser calculados e o valor agregado é zero.");
        }

        if (custoReal == 0m)
        {
            avisos.Add("Nenhum custo real lançado: o CPI está indisponível.");
        }

        return new ResultadoKpis(
            hoje,
            planejado,
            real,
            spi,
            obra.ValorContratado,
            ev,
            custoReal,
            cpi,
            desvioCusto,
            obra.DataInicio,
            obra.DataPrevisaoTermino,
            fimProjetado,
            desvioDias,
            pontos,
            curva.Truncado,
            avisos);
    }

    private static PontoKpis MontarPonto(
        PontoCurvaS ponto,
        decimal contratado,
        IReadOnlyCollection<CustoMes> custoPorMes,
        decimal custoRealTotal,
        DateOnly hoje)
    {
        var acumulado = ponto.Data >= hoje ? custoRealTotal : CustoAcumuladoAteOMes(custoPorMes, ponto.Data);

        decimal? spi = null;
        if (ponto.Planejado is { } planejado && ponto.Real is { } realDoPonto)
        {
            spi = Seguro(() => IndicadoresObraCalculo.Spi(realDoPonto, planejado));
        }

        decimal? ev = null;
        decimal? cpi = null;
        if (ponto.Real is { } r)
        {
            var valorAgregado = IndicadoresObraCalculo.ValorAgregado(r, contratado);
            ev = valorAgregado;
            cpi = Seguro(() => IndicadoresObraCalculo.Cpi(valorAgregado, acumulado));
        }

        return new PontoKpis(ponto.Data, ponto.Planejado, ponto.Real, spi, acumulado, ev, cpi);
    }

    private static decimal CustoAcumuladoAteOMes(IReadOnlyCollection<CustoMes> custoPorMes, DateOnly data)
    {
        var limite = new DateOnly(data.Year, data.Month, 1);
        return Somar(custoPorMes
            .Where(c => new DateOnly(c.Competencia.Year, c.Competencia.Month, 1) <= limite)
            .Select(c => c.Valor));
    }

    /// <summary>Desvio de prazo em dias (formula do dashboard admin); null se a divisao estourar.</summary>
    private static int? DesvioPrazo(Obra obra, DateOnly hoje, decimal avancoReal)
    {
        try
        {
            return IndicadoresObraCalculo.DesvioProjetadoDias(obra.DataInicio, obra.DataPrevisaoTermino, hoje, avancoReal);
        }
        catch (Exception e) when (e is OverflowException or DivideByZeroException)
        {
            return null;
        }
    }

    private static decimal? Seguro(Func<decimal?> formula)
    {
        try
        {
            return formula();
        }
        catch (Exception e) when (e is OverflowException or DivideByZeroException)
        {
            return null;
        }
    }

    /// <summary>Soma que satura em decimal.MaxValue/MinValue em vez de estourar.</summary>
    private static decimal Somar(IEnumerable<decimal> valores)
    {
        var total = 0m;
        foreach (var valor in valores)
        {
            try
            {
                total += valor;
            }
            catch (OverflowException)
            {
                total = valor > 0m ? decimal.MaxValue : decimal.MinValue;
            }
        }

        return total;
    }

    /// <summary>Diferenca que satura em decimal.MaxValue/MinValue em vez de estourar (o sinal e o do minuendo).</summary>
    private static decimal Subtrair(decimal minuendo, decimal subtraendo)
    {
        try
        {
            return minuendo - subtraendo;
        }
        catch (OverflowException)
        {
            return minuendo > 0m ? decimal.MaxValue : decimal.MinValue;
        }
    }
}
