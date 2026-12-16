namespace KhazObras.Application.Dtos.Pipelines;

/// <summary>
/// Corpo do PUT /pipeline/{id}: substitui todos os campos (omitido = sem valor, exceto nome e etapa, obrigatorios).
/// Mover a oportunidade de etapa e um PUT com a nova <c>EtapaFunil</c>.
/// </summary>
public sealed record UpdatePipelineRequest(
    string? NomeClientePotencial,
    decimal? ValorEstimado,
    decimal? Probabilidade,
    string? EtapaFunil) : IPipelineCampos;
