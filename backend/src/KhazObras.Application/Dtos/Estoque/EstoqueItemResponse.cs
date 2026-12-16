namespace KhazObras.Application.Dtos.Estoque;

/// <summary>Item de estoque de uma obra (so rotas Admin/Master devolvem este tipo; o cliente nao tem acesso a estoque).</summary>
public sealed record EstoqueItemResponse(
    Guid Id,
    Guid ObraId,
    string Nome,
    string Unidade,
    decimal QuantidadeAtual,
    DateTime CreatedAt,
    DateTime UpdatedAt);
