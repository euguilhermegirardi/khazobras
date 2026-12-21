namespace KhazObras.Application.Dtos.Rdo;

/// <summary>
/// Corpo do PUT /obras/{obraId}/rdo/{id}: substituicao completa (mesmos campos e regras do POST). Ocorrencias, observacoes
/// e equipe ausentes limpam o campo.
/// </summary>
public sealed record UpdateRdoRequest(
    DateOnly? Data,
    string? ClimaManha,
    string? ClimaTarde,
    string? CondicaoTrabalho,
    List<RdoEquipeItemRequest?>? Equipe,
    string? ServicosExecutados,
    string? Ocorrencias,
    string? Observacoes) : IRdoCampos;
