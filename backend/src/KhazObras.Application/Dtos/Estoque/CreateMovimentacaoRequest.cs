namespace KhazObras.Application.Dtos.Estoque;

/// <summary>
/// Corpo do POST /obras/{obraId}/estoque/itens/{itemId}/movimentacoes. <c>Tipo</c>: <c>entrada</c> ou <c>saida</c>
/// (sem diferenciar caixa); <c>Data</c>: <c>yyyy-MM-dd</c>. Campos anulaveis para o validator responder 400 quando faltam.
/// </summary>
public sealed record CreateMovimentacaoRequest(string? Tipo, decimal? Quantidade, DateOnly? Data);
