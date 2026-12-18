namespace KhazObras.Application.Dtos.ProximasAcoes;

/// <summary>
/// Corpo do POST /obras/{obraId}/proximas-acoes. A obra vem da rota (nunca do corpo; campos desconhecidos sao ignorados).
/// <c>Status</c> e opcional (padrao <c>pendente</c>) e vem em snake_case: pendente, em_andamento ou concluida.
/// </summary>
public sealed record CreateProximaAcaoRequest(string? Descricao, string? Responsavel, DateOnly? Prazo, string? Status) : IProximaAcaoCampos;
