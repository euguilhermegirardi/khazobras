namespace KhazObras.Application.Dtos.Rdo;

/// <summary>
/// Corpo do POST /obras/{obraId}/rdo. A obra vem da rota (nunca do corpo; campos desconhecidos sao ignorados).
/// Clima e condicao em snake_case: clima sol|nublado|chuva|chuva_forte; condicao normal|parcial|paralisado.
/// <c>Equipe</c> ausente = lista vazia. <c>Ocorrencias</c> e <c>Observacoes</c> vazios viram null.
/// </summary>
public sealed record CreateRdoRequest(
    DateOnly? Data,
    string? ClimaManha,
    string? ClimaTarde,
    string? CondicaoTrabalho,
    List<RdoEquipeItemRequest?>? Equipe,
    string? ServicosExecutados,
    string? Ocorrencias,
    string? Observacoes) : IRdoCampos;
