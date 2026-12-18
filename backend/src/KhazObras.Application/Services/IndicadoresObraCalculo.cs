using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Application.Services;

/// <summary>Resultado do calculo dos indicadores de uma obra. Valores SEM arredondar (arredonda-se so na borda, no DTO).</summary>
/// <param name="AvancoReal">Percentual 0..100.</param>
/// <param name="AvancoPlanejado">Percentual 0..100 (so etapas com as duas datas previstas).</param>
/// <param name="EtapasSemDatas">Etapas fora do avanco planejado por faltar data de inicio ou de fim previstas.</param>
/// <param name="Spi">Real / planejado; null se planejado = 0.</param>
/// <param name="ValorAgregado">EV = avanco real (fracao) x valor contratado.</param>
/// <param name="Cpi">EV / custo real; null se custo real = 0.</param>
/// <param name="MargemPercentual">Margem / valor medido x 100; null se medido = 0.</param>
public sealed record IndicadoresObra(
    decimal AvancoReal,
    decimal AvancoPlanejado,
    int EtapasSemDatas,
    decimal? Spi,
    decimal ValorAgregado,
    decimal? Cpi,
    decimal CustoReal,
    decimal ValorMedido,
    decimal ValorAMedir,
    decimal MargemReais,
    decimal? MargemPercentual,
    int? DiasRestantes,
    int AtrasoDias,
    int? DesvioProjetadoDias);

/// <summary>Um mes da serie do grafico (custo real e valor medido, mensais e acumulados). Mes sem dado = 0.</summary>
public sealed record PontoMensal(
    DateOnly Competencia, decimal Custo, decimal Medido, decimal CustoAcumulado, decimal MedidoAcumulado);

/// <summary>
/// UNICO lugar das formulas dos indicadores do dashboard ADMIN e do comparativo. Classe pura (sem banco, sem relogio:
/// "hoje" entra por parametro) e testavel.
///
/// *** FORMULAS PROVISORIAS *** As formulas de SPI, CPI e margem do engenheiro ainda NAO foram confirmadas
/// (docs/PLAN-09-frontend.md, "Decisoes que travam o escopo"). Quando ele responder, troque AQUI e so aqui;
/// <see cref="FormulasProvisorias"/> vira false e os testes de IndicadoresObraCalculoTests dizem o que muda.
///
/// Unidades: percentuais em 0..100; dinheiro em decimal (nunca double). Nada e arredondado aqui; o servico arredonda na
/// borda (percentuais 1 casa, SPI/CPI 2 casas, dinheiro 2 casas, afastando de zero).
/// </summary>
public static class IndicadoresObraCalculo
{
    /// <summary>Enquanto true, a resposta leva <c>formulasProvisorias: true</c> e o rotulo para a tela avisar o usuario.</summary>
    public const bool FormulasProvisorias = true;

    public const string RotuloFormulasProvisorias =
        "Fórmulas provisórias: SPI, CPI e margem ainda não foram confirmados com o engenheiro.";

    /// <summary>Acima disso (em meses) a serie mensal nao preenche os meses vazios (protege contra datas absurdas).</summary>
    public const int LimiteMesesPreenchimento = 240;

    /// <summary>Limite do desvio projetado em dias (cerca de 100 anos), para nao estourar com avanco minusculo.</summary>
    private const int LimiteDesvioDias = 36500;

    /// <summary>Peso valido da etapa: negativo conta 0.</summary>
    public static decimal Peso(Etapa etapa) => Math.Max(etapa.PercentualPeso, 0m);

    /// <summary>
    /// UNICA media ponderada por peso (usada pelo avanco real, pelo planejado e pela Curva S): soma(peso x valor) / soma(peso);
    /// se a soma dos pesos for 0 cai na media simples; sem itens = 0. O peso ja deve vir sem negativos (<see cref="Peso"/>).
    /// </summary>
    public static decimal MediaPonderada(IReadOnlyCollection<(decimal Peso, decimal Valor)> itens)
    {
        if (itens.Count == 0)
        {
            return 0m;
        }

        var somaPesos = itens.Sum(x => x.Peso);
        return somaPesos > 0m
            ? itens.Sum(x => x.Peso * x.Valor) / somaPesos
            : itens.Sum(x => x.Valor) / itens.Count;
    }

    /// <summary>
    /// PROVISORIA (mesma regra do dashboard do cliente, que delega para ca): avanco real % = soma(peso x % concluido) / soma(peso).
    /// Peso negativo conta 0; se a soma dos pesos for 0 cai na media simples; sem etapas = 0. Sem arredondar.
    /// </summary>
    public static decimal AvancoRealBruto(IReadOnlyCollection<Etapa> etapas) =>
        MediaPonderada(etapas.Select(e => (Peso(e), e.PercentualConcluido)).ToList());

    /// <summary>
    /// PROVISORIA: fracao planejada (0..1) da etapa hoje, linear entre inicio e fim previstos. Antes do inicio = 0;
    /// no dia do fim ou depois = 1; entre os dois = (hoje - inicio) / (fim - inicio) em dias.
    /// Se fim &lt;= inicio (dado invertido) a etapa vale 0 antes do inicio e 1 a partir dele.
    /// </summary>
    public static decimal FracaoPlanejada(DateOnly inicio, DateOnly fim, DateOnly hoje)
    {
        if (hoje < inicio)
        {
            return 0m;
        }

        if (hoje >= fim)
        {
            return 1m;
        }

        // Aqui inicio <= hoje < fim, entao fim > inicio: o divisor nunca e zero.
        return (decimal)(hoje.DayNumber - inicio.DayNumber) / (fim.DayNumber - inicio.DayNumber);
    }

    /// <summary>Percentual planejado (0..100) da etapa hoje; null se faltar qualquer uma das duas datas previstas.</summary>
    public static decimal? PercentualPlanejadoEtapa(Etapa etapa, DateOnly hoje) =>
        etapa.DataInicioPrevista is { } inicio && etapa.DataFimPrevista is { } fim
            ? FracaoPlanejada(inicio, fim, hoje) * 100m
            : null;

    /// <summary>
    /// PROVISORIA: avanco planejado % hoje = soma(peso x fracao planejada) / soma(peso) x 100, so com etapas que tem as duas
    /// datas previstas (as demais ficam fora e voltam em <c>SemDatas</c> para a tela avisar). Mesma regra de peso do real
    /// (negativo = 0; soma 0 = media simples). Nenhuma etapa com datas = 0.
    /// </summary>
    public static (decimal Percentual, int SemDatas) AvancoPlanejadoBruto(IReadOnlyCollection<Etapa> etapas, DateOnly hoje)
    {
        var comDatas = new List<(decimal Peso, decimal Percentual)>();
        foreach (var etapa in etapas)
        {
            if (PercentualPlanejadoEtapa(etapa, hoje) is { } percentual)
            {
                comDatas.Add((Peso(etapa), percentual));
            }
        }

        var semDatas = etapas.Count - comDatas.Count;
        if (comDatas.Count == 0)
        {
            return (0m, semDatas);
        }

        return (MediaPonderada(comDatas), semDatas);
    }

    /// <summary>PROVISORIA: SPI = avanco real / avanco planejado; null se o planejado for 0.</summary>
    public static decimal? Spi(decimal avancoReal, decimal avancoPlanejado) =>
        avancoPlanejado == 0m ? null : avancoReal / avancoPlanejado;

    /// <summary>PROVISORIA: valor agregado EV = avanco real (%) / 100 x valor contratado.</summary>
    public static decimal ValorAgregado(decimal avancoReal, decimal valorContratado) =>
        avancoReal / 100m * valorContratado;

    /// <summary>PROVISORIA: CPI = EV / custo real (AC, soma dos lancamentos do financeiro); null se AC = 0.</summary>
    public static decimal? Cpi(decimal valorAgregado, decimal custoReal) =>
        custoReal == 0m ? null : valorAgregado / custoReal;

    /// <summary>PROVISORIA: margem realizada (R$) = valor medido (approved + invoice_issued) - custo real. Pode ser negativa.</summary>
    public static decimal MargemReais(decimal valorMedido, decimal custoReal) => valorMedido - custoReal;

    /// <summary>PROVISORIA: margem % = margem / valor medido x 100; null se o medido for 0.</summary>
    public static decimal? MargemPercentual(decimal valorMedido, decimal custoReal) =>
        valorMedido == 0m ? null : MargemReais(valorMedido, custoReal) / valorMedido * 100m;

    /// <summary>Dias ate a previsao de termino (negativo = passou da data); null sem previsao.</summary>
    public static int? DiasRestantes(DateOnly? previsao, DateOnly hoje) =>
        previsao is { } p ? p.DayNumber - hoje.DayNumber : null;

    /// <summary>Dias de atraso: hoje - previsao se a previsao ja passou e a obra nao esta concluida; senao 0.</summary>
    public static int AtrasoDias(DateOnly? previsao, DateOnly hoje, ObraStatus status) =>
        previsao is { } p && status != ObraStatus.Concluida && hoje > p ? hoje.DayNumber - p.DayNumber : 0;

    /// <summary>
    /// PROVISORIA: desvio projetado do prazo (dias; positivo = termina depois da previsao). Ritmo constante:
    /// duracao projetada = dias decorridos desde o inicio / (avanco real / 100); desvio = projetada - (previsao - inicio).
    /// Null sem data de inicio ou de previsao, com avanco real 0, obra ainda nao iniciada ou previsao &lt;= inicio.
    /// Arredondado para dia inteiro e limitado a +-36500.
    /// </summary>
    public static int? DesvioProjetadoDias(DateOnly? inicio, DateOnly? previsao, DateOnly hoje, decimal avancoReal)
    {
        if (inicio is not { } i || previsao is not { } p || avancoReal <= 0m)
        {
            return null;
        }

        var decorridos = hoje.DayNumber - i.DayNumber;
        var planejados = p.DayNumber - i.DayNumber;
        if (decorridos <= 0 || planejados <= 0)
        {
            return null;
        }

        var projetados = decorridos / (avancoReal / 100m);
        var desvio = Math.Round(projetados - planejados, 0, MidpointRounding.AwayFromZero);
        return (int)Math.Clamp(desvio, -LimiteDesvioDias, LimiteDesvioDias);
    }

    /// <summary>Etapa atrasada = nao concluida (status diferente de "concluida" e % &lt; 100) e fim previsto anterior a hoje.</summary>
    public static bool EtapaAtrasada(Etapa etapa, DateOnly hoje) =>
        etapa.Status != "concluida"
        && etapa.PercentualConcluido < 100m
        && etapa.DataFimPrevista is { } fim
        && fim < hoje;

    /// <summary>Todos os indicadores de uma obra (usado pelo dashboard e pelo comparativo: um unico caminho de calculo).</summary>
    public static IndicadoresObra Calcular(
        Obra obra, IReadOnlyCollection<Etapa> etapas, decimal custoReal, decimal valorMedido, DateOnly hoje)
    {
        var real = AvancoRealBruto(etapas);
        var (planejado, semDatas) = AvancoPlanejadoBruto(etapas, hoje);
        var ev = ValorAgregado(real, obra.ValorContratado);

        return new IndicadoresObra(
            real,
            planejado,
            semDatas,
            Spi(real, planejado),
            ev,
            Cpi(ev, custoReal),
            custoReal,
            valorMedido,
            obra.ValorContratado - valorMedido,
            MargemReais(valorMedido, custoReal),
            MargemPercentual(valorMedido, custoReal),
            DiasRestantes(obra.DataPrevisaoTermino, hoje),
            AtrasoDias(obra.DataPrevisaoTermino, hoje, obra.Status),
            DesvioProjetadoDias(obra.DataInicio, obra.DataPrevisaoTermino, hoje, real));
    }

    /// <summary>
    /// Serie mensal ordenada: um ponto por mes entre o primeiro e o ultimo mes com dado (de custo OU de medicao), com 0 nos
    /// meses sem dado, mais os acumulados. Competencias do mesmo mes somam. Se o intervalo passar de
    /// <see cref="LimiteMesesPreenchimento"/> meses, so os meses com dado saem (sem preencher).
    /// </summary>
    public static IReadOnlyList<PontoMensal> SerieMensal(IEnumerable<CustoMes> custos, IEnumerable<MedidoMes> medidos)
    {
        var custoPorMes = new Dictionary<DateOnly, decimal>();
        foreach (var c in custos)
        {
            var mes = PrimeiroDia(c.Competencia);
            custoPorMes[mes] = custoPorMes.GetValueOrDefault(mes) + c.Valor;
        }

        var medidoPorMes = new Dictionary<DateOnly, decimal>();
        foreach (var m in medidos)
        {
            var mes = PrimeiroDia(m.Competencia);
            medidoPorMes[mes] = medidoPorMes.GetValueOrDefault(mes) + m.Valor;
        }

        var comDado = custoPorMes.Keys.Union(medidoPorMes.Keys).OrderBy(d => d).ToList();
        if (comDado.Count == 0)
        {
            return [];
        }

        var primeiro = comDado[0];
        var ultimo = comDado[^1];
        var distancia = (ultimo.Year - primeiro.Year) * 12 + (ultimo.Month - primeiro.Month);
        var meses = distancia <= LimiteMesesPreenchimento
            ? Enumerable.Range(0, distancia + 1).Select(primeiro.AddMonths).ToList()
            : comDado;

        var serie = new List<PontoMensal>(meses.Count);
        var custoAcumulado = 0m;
        var medidoAcumulado = 0m;
        foreach (var mes in meses)
        {
            var custo = custoPorMes.GetValueOrDefault(mes);
            var medido = medidoPorMes.GetValueOrDefault(mes);
            custoAcumulado += custo;
            medidoAcumulado += medido;
            serie.Add(new PontoMensal(mes, custo, medido, custoAcumulado, medidoAcumulado));
        }

        return serie;
    }

    public static decimal Arredondar(decimal valor, int casas) =>
        Math.Round(valor, casas, MidpointRounding.AwayFromZero);

    public static decimal? Arredondar(decimal? valor, int casas) =>
        valor is { } v ? Arredondar(v, casas) : null;

    private static DateOnly PrimeiroDia(DateOnly data) => new(data.Year, data.Month, 1);
}
