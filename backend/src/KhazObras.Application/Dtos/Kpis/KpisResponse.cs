namespace KhazObras.Application.Dtos.Kpis;

/// <summary>
/// KPIs da obra (SPEC secao 6, item 19: SPI/CPI): EXCLUSIVOS do admin (<c>RequireAuthorization("AdminOrMaster")</c>); o cliente
/// nunca ve custo real (secao 5, regra 7). Tipo proprio, separado dos DTOs do cliente: nenhum DTO do cliente pode referenciar
/// este grafo. Percentuais 0..100 com 1 casa; SPI/CPI com 2 casas; dinheiro com 2 casas. Todo campo anulavel e null quando falta
/// dado ("n/d" na tela); a lista <c>Avisos</c> diz o que e por que. FORMULAS PROVISORIAS (<c>FormulasProvisorias: true</c>).
/// Indicadores de qualidade (NCFs, acidentes, checklists, fotos de RDO) NAO existem: o sistema nao tem modelo de dados para eles.
/// </summary>
public sealed record KpisResponse(
    Guid ObraId,
    DateOnly Hoje,
    KpisPrazoResponse Prazo,
    KpisCustoResponse Custo,
    IReadOnlyList<KpisMesResponse> SerieMensal,
    bool Truncado,
    int LimiteMeses,
    IReadOnlyList<string> Avisos,
    bool FormulasProvisorias,
    string? RotuloFormulas);

/// <summary>
/// Prazo. Spi = avanco real / planejado (null se planejado = 0); DesvioPontos = real - planejado (ja arredondados, em pontos
/// percentuais); InicioPrevisto/FimPrevisto = datas da obra; FimProjetado e DesvioPrazoDias (positivo = atraso) null sem base.
/// </summary>
public sealed record KpisPrazoResponse(
    decimal AvancoPlanejado,
    decimal AvancoReal,
    decimal? Spi,
    decimal DesvioPontos,
    DateOnly? InicioPrevisto,
    DateOnly? FimPrevisto,
    DateOnly? FimProjetado,
    int? DesvioPrazoDias);

/// <summary>
/// Custo. ValorAgregado (EV) = avanco real x contratado; CustoReal (AC) = soma dos lancamentos do financeiro; Cpi = EV / AC
/// (null se AC = 0); DesvioCusto = AC - EV (positivo = gastou acima do previsto para o avanco).
/// </summary>
public sealed record KpisCustoResponse(
    decimal ValorContratado,
    decimal ValorAgregado,
    decimal CustoReal,
    decimal? Cpi,
    decimal DesvioCusto);

/// <summary>
/// Ponto da serie: dia 1 de cada mes (yyyy-MM-01) e mais o ponto de hoje (data de hoje, nao dia 1). Avancos e valor agregado
/// do passado sao ESTIMADOS (sem historico); sao null depois de hoje. CustoRealAcumulado = lancamentos com competencia ate o mes
/// do ponto; do ponto de hoje em diante vale o custo real total.
/// </summary>
public sealed record KpisMesResponse(
    DateOnly Mes,
    decimal? AvancoPlanejado,
    decimal? AvancoReal,
    decimal? Spi,
    decimal CustoRealAcumulado,
    decimal? ValorAgregado,
    decimal? Cpi);
