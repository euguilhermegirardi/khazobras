namespace KhazObras.Application.Dtos.CurvaS;

/// <summary>
/// Curva S da obra (SPEC secao 6, item 4): EXCLUSIVA do admin (<c>RequireAuthorization("AdminOrMaster")</c>); o cliente nao ve
/// Curva S (secao 5). Tipo proprio, separado dos DTOs do cliente. So percentuais e datas: sem custo, margem nem valores em R$.
/// Percentuais em 0..100 com 1 casa (afastando de zero). <c>AvancoPlanejado</c>/<c>AvancoReal</c> sao os de HOJE e batem com
/// o dashboard admin; null se nao houver base (sem etapas, ou nenhuma etapa com as duas datas previstas, no caso do planejado).
/// <c>DesvioPontos</c> = real - planejado (dos valores ja arredondados); null se um dos dois for null.
/// <c>Pontos</c> vazio = nada a desenhar (obra sem etapas ou sem datas): 200, nao 404.
/// </summary>
public sealed record CurvaSResponse(
    Guid ObraId,
    DateOnly Hoje,
    decimal? AvancoPlanejado,
    decimal? AvancoReal,
    decimal? DesvioPontos,
    int EtapasSemDatas,
    IReadOnlyList<string> Avisos,
    bool FormulasProvisorias,
    string? RotuloFormulas,
    bool Truncado,
    IReadOnlyList<CurvaSPontoResponse> Pontos);

/// <summary>Data (yyyy-MM-dd). Real = null depois de hoje; Planejado = null se nenhuma etapa tem as duas datas previstas.</summary>
public sealed record CurvaSPontoResponse(DateOnly Data, decimal? Planejado, decimal? Real);
