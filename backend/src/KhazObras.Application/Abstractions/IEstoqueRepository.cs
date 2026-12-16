using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

public enum RegistroMovimentacaoStatus
{
    Ok,
    /// <summary>Item inexistente ou de outra obra.</summary>
    ItemNaoEncontrado,
    /// <summary>Saida maior que o saldo: nada foi gravado.</summary>
    SaldoInsuficiente,
    /// <summary>Entrada levaria o saldo acima do limite de NUMERIC(12,2): nada foi gravado.</summary>
    SaldoExcedeLimite
}

/// <summary><c>QuantidadeAtual</c> e o saldo do item logo apos a movimentacao (so vale com <c>Ok</c>).</summary>
public sealed record RegistroMovimentacaoResultado(RegistroMovimentacaoStatus Status, decimal QuantidadeAtual = 0);

public enum RemocaoItemStatus
{
    Removido,
    NaoEncontrado,
    /// <summary>O item tem historico de movimentacoes: nao e removido.</summary>
    TemMovimentacoes
}

/// <summary>
/// Estoque por obra (tabelas estoque_itens e estoque_movimentacoes, schema 006). Todo acesso a item leva o
/// <c>obraId</c> e filtra por ele no SQL; a movimentacao nao tem obra_id, entao toda consulta junta com o item.
/// </summary>
public interface IEstoqueRepository
{
    Task<EstoqueItem> CreateItemAsync(EstoqueItem item, CancellationToken ct = default);
    Task<EstoqueItem?> GetItemByIdAsync(Guid obraId, Guid id, CancellationToken ct = default);
    Task<IReadOnlyList<EstoqueItem>> GetItensByObraIdAsync(Guid obraId, string? busca, CancellationToken ct = default);

    /// <summary>Atualiza nome e unidade (nunca o saldo). Null se o item nao existe nesta obra.</summary>
    Task<EstoqueItem?> UpdateItemAsync(EstoqueItem item, CancellationToken ct = default);

    Task<RemocaoItemStatus> DeleteItemAsync(Guid obraId, Guid id, CancellationToken ct = default);

    /// <summary>Mais recentes primeiro (data, depois created_at), no maximo <paramref name="limite"/>.</summary>
    Task<IReadOnlyList<EstoqueMovimentacao>> GetMovimentacoesAsync(Guid obraId, Guid itemId, int limite, CancellationToken ct = default);

    /// <summary>
    /// Grava a movimentacao e atualiza o saldo na mesma transacao, com a guarda contra saldo negativo no proprio UPDATE.
    /// </summary>
    Task<RegistroMovimentacaoResultado> RegistrarMovimentacaoAsync(Guid obraId, EstoqueMovimentacao movimentacao, CancellationToken ct = default);
}
