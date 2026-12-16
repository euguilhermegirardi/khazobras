namespace KhazObras.Application.Dtos.Estoque;

/// <summary><c>Tipo</c> sai em PascalCase (<c>Entrada</c> ou <c>Saida</c>).</summary>
public sealed record EstoqueMovimentacaoResponse(
    Guid Id,
    Guid ItemId,
    string Tipo,
    decimal Quantidade,
    DateOnly Data,
    DateTime CreatedAt);

/// <summary>Resposta do POST de movimentacao: o lancamento e o saldo do item logo depois dele.</summary>
public sealed record RegistrarMovimentacaoResponse(EstoqueMovimentacaoResponse Movimentacao, decimal QuantidadeAtual);
