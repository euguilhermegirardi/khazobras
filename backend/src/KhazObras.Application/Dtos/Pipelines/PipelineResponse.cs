namespace KhazObras.Application.Dtos.Pipelines;

/// <summary>
/// Oportunidade do funil. <c>EtapaFunil</c> sai em PascalCase (<c>Lead</c>, <c>Contato</c>, <c>Proposta</c>,
/// <c>Negociacao</c>, <c>Ganho</c>, <c>Perdido</c>); dado antigo fora da lista sai como foi guardado.
/// <c>ValorEstimado</c> e <c>Probabilidade</c> sao internos: so Admin/Master (nenhuma rota de cliente).
/// </summary>
public sealed record PipelineResponse(
    Guid Id,
    string NomeClientePotencial,
    decimal? ValorEstimado,
    decimal? Probabilidade,
    string EtapaFunil,
    DateTime CreatedAt,
    DateTime UpdatedAt);
