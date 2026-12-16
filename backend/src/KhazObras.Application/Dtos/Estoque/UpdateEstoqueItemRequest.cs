namespace KhazObras.Application.Dtos.Estoque;

/// <summary>Corpo do PUT /obras/{obraId}/estoque/itens/{itemId}. Nunca altera o saldo.</summary>
public sealed record UpdateEstoqueItemRequest(string? Nome, string? Unidade) : IEstoqueItemCampos;
