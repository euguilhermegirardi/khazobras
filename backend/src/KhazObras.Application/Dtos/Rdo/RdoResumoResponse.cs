namespace KhazObras.Application.Dtos.Rdo;

/// <summary>
/// Item da listagem do RDO. <c>ServicosExecutados</c> vem truncado em 200 caracteres no total (a reticencia U+2026 conta); o texto completo
/// esta no detalhe. <c>TemOcorrencias</c> = ha texto de ocorrencias.
/// </summary>
public sealed record RdoResumoResponse(
    Guid Id,
    DateOnly Data,
    string ClimaManha,
    string ClimaTarde,
    string CondicaoTrabalho,
    int TotalPessoas,
    string ServicosExecutados,
    bool TemOcorrencias);
