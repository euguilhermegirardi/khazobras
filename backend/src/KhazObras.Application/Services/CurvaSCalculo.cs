using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

/// <summary>Um ponto da Curva S SEM arredondar (arredonda-se so na borda, no servico). Real null = depois de hoje.</summary>
public sealed record PontoCurvaS(DateOnly Data, decimal? Planejado, decimal? Real);

/// <summary>Resultado do calculo da Curva S. Os avancos de topo sao os de "hoje", exista ou nao um ponto em hoje.</summary>
/// <param name="AvancoPlanejado">Null se nenhuma etapa tem as duas datas previstas.</param>
/// <param name="AvancoReal">Null se a obra nao tem etapas.</param>
/// <param name="EtapasSemDatas">Etapas que ficaram fora do planejado (sem as duas datas previstas) ou cujo real nao pode ser datado.</param>
public sealed record ResultadoCurvaS(
    DateOnly Hoje,
    decimal? AvancoPlanejado,
    decimal? AvancoReal,
    int EtapasSemDatas,
    IReadOnlyList<string> Avisos,
    bool Truncado,
    IReadOnlyList<PontoCurvaS> Pontos);

/// <summary>
/// Calculo da Curva S da obra (SPEC secao 6, item 4; exclusiva do admin). Classe pura: sem banco e sem relogio ("hoje" entra
/// por parametro). Reusa <see cref="IndicadoresObraCalculo"/> para o planejado, a media ponderada e o peso, de modo que o
/// ponto de hoje bate com o dashboard admin por construcao.
///
/// *** FORMULAS PROVISORIAS *** O sistema NAO guarda historico de avanco (nao ha snapshot de % ao longo do tempo), entao a
/// curva REAL do passado e uma ESTIMATIVA a partir das datas reais e do % atual de cada etapa. Quando houver historico
/// (tabela de snapshots, script novo, a confirmar com o engenheiro) troque AQUI e so aqui.
///
/// Planejado(d): igual ao avanco planejado do dashboard avaliado em d (linear entre inicio e fim previstos, ponderado pelo
/// peso; etapa sem as duas datas previstas fica de fora).
///
/// Real(d), d &lt;= hoje, por etapa (P = % concluido ATUAL; P = 0 vale 0 sempre):
///   inicio = data_inicio_real, senao data_inicio_prevista, senao hoje (sem data nenhuma: degrau em hoje);
///   fim    = data_fim_real; senao data_fim_prevista se P &gt;= 100; senao hoje;
///   inicio e fim sao limitados a hoje; valor(d) = P x fracao linear de d entre inicio e fim (0 antes do inicio, 1 a partir
///   do fim; fim &lt;= inicio vira degrau no inicio).
/// Real(d) = media ponderada pelo peso de TODAS as etapas (mesma regra do avanco real do dashboard). Como fim &lt;= hoje, cada
/// etapa vale exatamente P em hoje: Real(hoje) = avancoReal do dashboard, para qualquer dado. Para dado consistente (fim real
/// com 100%) a etapa concluida vai de 0 a 100% entre as duas datas reais, como no enunciado. Depois de hoje, real = null.
/// </summary>
public static class CurvaSCalculo
{
    public const bool FormulasProvisorias = true;

    public const string RotuloFormulasProvisorias =
        "Fórmulas provisórias: o sistema não guarda o histórico de avanço, então o realizado ao longo do tempo é uma " +
        "estimativa feita a partir das datas reais e do percentual atual de cada etapa. O planejado é linear entre o início " +
        "e o fim previstos de cada etapa, ponderado pelo peso. Ainda não confirmado com o engenheiro.";

    /// <summary>Teto de pontos da serie; acima disso corta o fim e marca <c>truncado</c>.</summary>
    public const int LimitePontos = 120;

    public static ResultadoCurvaS Calcular(IReadOnlyCollection<Etapa> etapas, DateOnly hoje)
    {
        var avisos = new List<string>();
        if (etapas.Count == 0)
        {
            avisos.Add("A obra ainda não tem etapas cadastradas.");
            return new ResultadoCurvaS(hoje, null, null, 0, avisos, false, []);
        }

        var haPlanejado = etapas.Any(TemDatasPrevistas);
        var semPlanejado = etapas.Count(e => !TemDatasPrevistas(e));
        var semDataReal = etapas.Count(RealSemData);
        var semDatas = etapas.Count(e => !TemDatasPrevistas(e) || RealSemData(e));

        var avancoReal = RealEm(etapas, hoje, hoje);
        decimal? avancoPlanejado = haPlanejado ? IndicadoresObraCalculo.AvancoPlanejadoBruto(etapas, hoje).Percentual : null;

        if (semPlanejado > 0)
        {
            avisos.Add(
                $"{semPlanejado} etapa(s) sem data prevista de início ou de fim ficaram fora do avanço planejado.");
        }

        if (semDataReal > 0)
        {
            avisos.Add(
                $"{semDataReal} etapa(s) com avanço mas sem data de início (real ou prevista): o avanço delas aparece só a partir de hoje.");
        }

        if (etapas.All(e => IndicadoresObraCalculo.Peso(e) <= 0m))
        {
            avisos.Add("Nenhuma etapa tem peso maior que zero: as etapas foram ponderadas igualmente (média simples).");
        }

        var datas = etapas
            .SelectMany(e => new[] { e.DataInicioPrevista, e.DataFimPrevista, e.DataInicioReal, e.DataFimReal })
            .Where(d => d.HasValue)
            .Select(d => d!.Value)
            .ToList();
        if (datas.Count == 0)
        {
            avisos.Add("Nenhuma etapa tem datas: não há como montar a curva ao longo do tempo.");
            return new ResultadoCurvaS(hoje, avancoPlanejado, avancoReal, semDatas, avisos, false, []);
        }

        var previstas = etapas
            .SelectMany(e => new[] { e.DataInicioPrevista, e.DataFimPrevista })
            .Where(d => d.HasValue)
            .Select(d => d!.Value)
            .ToList();

        var primeiro = PrimeiroDiaDoMes(datas.Min());
        var ultimo = SuperiorDoMes(previstas.Count > 0 ? previstas.Max() : datas.Max());
        if (ultimo < primeiro)
        {
            ultimo = primeiro;
        }

        var totalMeses = (ultimo.Year - primeiro.Year) * 12 + (ultimo.Month - primeiro.Month) + 1;
        var datasDosPontos = new List<DateOnly>();
        for (var i = 0; i < Math.Min(totalMeses, LimitePontos + 1) && primeiro.AddMonthsSeguro(i) is { } mes; i++)
        {
            datasDosPontos.Add(mes);
        }

        var hojeDentro = hoje >= primeiro && hoje <= ultimo;
        var total = totalMeses;
        if (hojeDentro)
        {
            if (hoje.Day != 1)
            {
                total++;
            }

            datasDosPontos.Add(hoje);
        }

        var truncado = total > LimitePontos;
        if (truncado)
        {
            avisos.Add($"A curva tem mais de {LimitePontos} pontos; o fim foi cortado.");
        }

        var pontos = datasDosPontos
            .Distinct()
            .Order()
            .Take(LimitePontos)
            .Select(d => new PontoCurvaS(
                d,
                haPlanejado ? IndicadoresObraCalculo.AvancoPlanejadoBruto(etapas, d).Percentual : null,
                d <= hoje ? RealEm(etapas, d, hoje) : null))
            .ToList();

        return new ResultadoCurvaS(hoje, avancoPlanejado, avancoReal, semDatas, avisos, truncado, pontos);
    }

    /// <summary>Avanco real estimado (0..100) na data d (d &lt;= hoje), com a regra descrita na classe.</summary>
    public static decimal RealEm(IReadOnlyCollection<Etapa> etapas, DateOnly d, DateOnly hoje) =>
        IndicadoresObraCalculo.MediaPonderada(
            etapas.Select(e => (IndicadoresObraCalculo.Peso(e), RealEtapaEm(e, d, hoje))).ToList());

    /// <summary>Percentual real estimado (0..100) da etapa na data d.</summary>
    public static decimal RealEtapaEm(Etapa etapa, DateOnly d, DateOnly hoje)
    {
        var alvo = etapa.PercentualConcluido;
        if (alvo == 0m)
        {
            return 0m;
        }

        var inicio = Menor(etapa.DataInicioReal ?? etapa.DataInicioPrevista ?? hoje, hoje);
        var fim = Menor(
            etapa.DataFimReal ?? (alvo >= 100m ? etapa.DataFimPrevista : null) ?? hoje,
            hoje);

        return alvo * IndicadoresObraCalculo.FracaoPlanejada(inicio, fim, d);
    }

    private static bool TemDatasPrevistas(Etapa e) => e.DataInicioPrevista.HasValue && e.DataFimPrevista.HasValue;

    /// <summary>Tem avanco mas nenhuma data de inicio (real ou prevista): nao da para situar no tempo.</summary>
    private static bool RealSemData(Etapa e) =>
        e.PercentualConcluido > 0m && e.DataInicioReal is null && e.DataInicioPrevista is null;

    private static DateOnly Menor(DateOnly a, DateOnly b) => a <= b ? a : b;

    private static DateOnly PrimeiroDiaDoMes(DateOnly data) => new(data.Year, data.Month, 1);

    /// <summary>Menor dia 1 que e &gt;= data (a propria data se ja for dia 1): a borda de fechamento do mes.</summary>
    private static DateOnly SuperiorDoMes(DateOnly data) =>
        data.Day == 1 ? data : PrimeiroDiaDoMes(data).AddMonthsSeguro(1) ?? PrimeiroDiaDoMes(data);

    /// <summary>AddMonths que devolve null em vez de estourar o ano 9999 (datas absurdas nao podem gerar 500).</summary>
    private static DateOnly? AddMonthsSeguro(this DateOnly data, int meses)
    {
        try
        {
            return data.AddMonths(meses);
        }
        catch (ArgumentOutOfRangeException)
        {
            return null;
        }
    }
}
