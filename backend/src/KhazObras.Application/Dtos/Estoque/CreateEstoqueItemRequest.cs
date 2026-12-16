namespace KhazObras.Application.Dtos.Estoque;

/// <summary>
/// Corpo do POST /obras/{obraId}/estoque/itens. A obra vem da rota (nunca do corpo). O saldo comeca em 0 e so muda por
/// movimentacao: nao ha quantidade inicial (campos desconhecidos no corpo sao ignorados).
/// </summary>
public sealed record CreateEstoqueItemRequest(string? Nome, string? Unidade) : IEstoqueItemCampos;
