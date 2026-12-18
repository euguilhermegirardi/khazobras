namespace KhazObras.Application.Dtos.ProximasAcoes;

/// <summary>
/// Proxima acao de uma obra (so rotas Admin/Master devolvem este tipo). <c>Status</c> em PascalCase:
/// Pendente, EmAndamento ou Concluida. <c>Atrasada</c> = prazo anterior a hoje (Sao Paulo) e status diferente de Concluida.
/// </summary>
public sealed record ProximaAcaoResponse(
    Guid Id,
    Guid ObraId,
    string Descricao,
    string? Responsavel,
    DateOnly? Prazo,
    string Status,
    bool Atrasada,
    DateTime CreatedAt,
    DateTime UpdatedAt);
