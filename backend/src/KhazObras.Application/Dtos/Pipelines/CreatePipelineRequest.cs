namespace KhazObras.Application.Dtos.Pipelines;

/// <summary>
/// Corpo do POST /pipeline. Obrigatorios: <c>NomeClientePotencial</c> e <c>EtapaFunil</c> (<c>lead</c>, <c>contato</c>,
/// <c>proposta</c>, <c>negociacao</c>, <c>ganho</c>, <c>perdido</c>; sem diferenciar caixa). <c>ValorEstimado</c> (&gt;= 0)
/// e <c>Probabilidade</c> (0 a 100) sao opcionais, ate 2 casas.
/// </summary>
public sealed record CreatePipelineRequest(
    string? NomeClientePotencial,
    decimal? ValorEstimado,
    decimal? Probabilidade,
    string? EtapaFunil) : IPipelineCampos;
