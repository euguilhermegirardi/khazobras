using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Estoque em memoria (sem banco). Reproduz o SQL real: todo acesso a item filtra por obra, movimentacao so e lida/gravada
/// a partir do item da obra, saldo atualizado junto com a movimentacao e nunca negativo, remocao recusada com historico,
/// lista ordenada por nome, busca literal sem diferenciar caixa em nome/unidade.
/// </summary>
public sealed class FakeEstoqueRepository : IEstoqueRepository
{
    private readonly List<EstoqueItem> _itens = [];
    private readonly List<EstoqueMovimentacao> _movimentacoes = [];

    public IReadOnlyList<EstoqueItem> Itens => _itens;
    public IReadOnlyList<EstoqueMovimentacao> Movimentacoes => _movimentacoes;

    /// <summary>Quantas escritas (criar, atualizar, remover, movimentar) chegaram ao repositorio.</summary>
    public int Gravacoes { get; private set; }

    /// <summary>Dado inicial do cenario: nao conta como gravacao feita pela API.</summary>
    public void Semear(EstoqueItem item) => _itens.Add(item);

    public void SemearMovimentacao(EstoqueMovimentacao movimentacao) => _movimentacoes.Add(movimentacao);

    public Task<EstoqueItem> CreateItemAsync(EstoqueItem item, CancellationToken ct = default)
    {
        Gravacoes++;
        _itens.Add(item);
        return Task.FromResult(item);
    }

    public Task<EstoqueItem?> GetItemByIdAsync(Guid obraId, Guid id, CancellationToken ct = default) =>
        Task.FromResult(_itens.FirstOrDefault(i => i.Id == id && i.ObraId == obraId));

    public Task<IReadOnlyList<EstoqueItem>> GetItensByObraIdAsync(Guid obraId, string? busca, CancellationToken ct = default)
    {
        var consulta = _itens.Where(i => i.ObraId == obraId);

        if (!string.IsNullOrEmpty(busca))
        {
            consulta = consulta.Where(i =>
                i.Nome.Contains(busca, StringComparison.OrdinalIgnoreCase) ||
                i.Unidade.Contains(busca, StringComparison.OrdinalIgnoreCase));
        }

        return Task.FromResult<IReadOnlyList<EstoqueItem>>(
            consulta.OrderBy(i => i.Nome, StringComparer.Ordinal).ThenBy(i => i.Id).ToList());
    }

    public Task<EstoqueItem?> UpdateItemAsync(EstoqueItem item, CancellationToken ct = default)
    {
        var existente = _itens.FirstOrDefault(i => i.Id == item.Id && i.ObraId == item.ObraId);
        if (existente is null)
        {
            return Task.FromResult<EstoqueItem?>(null);
        }

        Gravacoes++;
        existente.Nome = item.Nome;
        existente.Unidade = item.Unidade;
        existente.UpdatedAt = item.UpdatedAt;
        return Task.FromResult<EstoqueItem?>(existente);
    }

    public Task<RemocaoItemStatus> DeleteItemAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        var item = _itens.FirstOrDefault(i => i.Id == id && i.ObraId == obraId);
        if (item is null)
        {
            return Task.FromResult(RemocaoItemStatus.NaoEncontrado);
        }

        if (_movimentacoes.Any(m => m.ItemId == id))
        {
            return Task.FromResult(RemocaoItemStatus.TemMovimentacoes);
        }

        Gravacoes++;
        _itens.Remove(item);
        return Task.FromResult(RemocaoItemStatus.Removido);
    }

    public Task<IReadOnlyList<EstoqueMovimentacao>> GetMovimentacoesAsync(Guid obraId, Guid itemId, int limite, CancellationToken ct = default)
    {
        // Junta com o item e filtra pela obra, como o SQL (a movimentacao nao tem obra_id).
        var lista = _movimentacoes
            .Where(m => m.ItemId == itemId && _itens.Any(i => i.Id == m.ItemId && i.ObraId == obraId))
            .OrderByDescending(m => m.Data)
            .ThenByDescending(m => m.CreatedAt)
            .ThenByDescending(m => m.Id)
            .Take(limite)
            .ToList();

        return Task.FromResult<IReadOnlyList<EstoqueMovimentacao>>(lista);
    }

    public Task<RegistroMovimentacaoResultado> RegistrarMovimentacaoAsync(Guid obraId, EstoqueMovimentacao movimentacao, CancellationToken ct = default)
    {
        var item = _itens.FirstOrDefault(i => i.Id == movimentacao.ItemId && i.ObraId == obraId);
        if (item is null)
        {
            return Task.FromResult(new RegistroMovimentacaoResultado(RegistroMovimentacaoStatus.ItemNaoEncontrado));
        }

        var delta = movimentacao.Tipo == "entrada" ? movimentacao.Quantidade : -movimentacao.Quantidade;
        var novoSaldo = item.QuantidadeAtual + delta;

        if (novoSaldo < 0)
        {
            return Task.FromResult(new RegistroMovimentacaoResultado(RegistroMovimentacaoStatus.SaldoInsuficiente));
        }

        if (novoSaldo > 9_999_999_999.99m)
        {
            return Task.FromResult(new RegistroMovimentacaoResultado(RegistroMovimentacaoStatus.SaldoExcedeLimite));
        }

        Gravacoes++;
        item.QuantidadeAtual = novoSaldo;
        item.UpdatedAt = DateTime.UtcNow;
        _movimentacoes.Add(movimentacao);
        return Task.FromResult(new RegistroMovimentacaoResultado(RegistroMovimentacaoStatus.Ok, novoSaldo));
    }
}
