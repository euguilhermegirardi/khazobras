using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Proximas acoes em memoria (sem banco). Reproduz o SQL real: todo acesso filtra por obra (inclusive atualizar e remover),
/// filtro de status exato, busca literal sem diferenciar caixa em descricao/responsavel, ordem (concluidas por ultimo, prazo
/// crescente com os sem prazo no fim, created_at, id) e teto de linhas. O SQL real (ILIKE com ESCAPE, NULLS LAST) nao e
/// exercitado aqui: fica no backlog (teste com Postgres real).
/// </summary>
public sealed class FakeProximaAcaoRepository : IProximaAcaoRepository
{
    private readonly List<ProximaAcao> _acoes = [];

    public IReadOnlyList<ProximaAcao> Acoes => _acoes;

    /// <summary>Quantas escritas (criar, atualizar, remover) chegaram ao repositorio.</summary>
    public int Gravacoes { get; private set; }

    /// <summary>Quantas leituras chegaram ao repositorio (prova que um acesso negado nem chega nele).</summary>
    public int Leituras { get; private set; }

    /// <summary>Ultimo limite recebido pela listagem.</summary>
    public int UltimoLimite { get; private set; }

    /// <summary>Dado inicial do cenario: nao conta como gravacao feita pela API.</summary>
    public void Semear(ProximaAcao acao) => _acoes.Add(acao);

    public Task<ProximaAcao> CreateAsync(ProximaAcao acao, CancellationToken ct = default)
    {
        Gravacoes++;
        _acoes.Add(acao);
        return Task.FromResult(acao);
    }

    public Task<ProximaAcao?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        Leituras++;
        return Task.FromResult(_acoes.FirstOrDefault(a => a.Id == id && a.ObraId == obraId));
    }

    public Task<IReadOnlyList<ProximaAcao>> GetByObraIdAsync(Guid obraId, string? busca, string? status, int limite, CancellationToken ct = default)
    {
        Leituras++;
        UltimoLimite = limite;

        var consulta = _acoes.Where(a => a.ObraId == obraId);

        if (status is not null)
        {
            consulta = consulta.Where(a => a.Status == status);
        }

        if (!string.IsNullOrEmpty(busca))
        {
            consulta = consulta.Where(a =>
                a.Descricao.Contains(busca, StringComparison.OrdinalIgnoreCase) ||
                (a.Responsavel?.Contains(busca, StringComparison.OrdinalIgnoreCase) ?? false));
        }

        var lista = consulta
            .OrderBy(a => a.Status == ProximaAcao.Concluida)
            .ThenBy(a => a.Prazo is null)
            .ThenBy(a => a.Prazo)
            .ThenBy(a => a.CreatedAt)
            .ThenBy(a => a.Id)
            .Take(limite)
            .ToList();

        return Task.FromResult<IReadOnlyList<ProximaAcao>>(lista);
    }

    public Task<ProximaAcao?> UpdateAsync(ProximaAcao acao, CancellationToken ct = default)
    {
        var existente = _acoes.FirstOrDefault(a => a.Id == acao.Id && a.ObraId == acao.ObraId);
        if (existente is null)
        {
            return Task.FromResult<ProximaAcao?>(null);
        }

        Gravacoes++;
        existente.Descricao = acao.Descricao;
        existente.Responsavel = acao.Responsavel;
        existente.Prazo = acao.Prazo;
        existente.Status = acao.Status;
        existente.UpdatedAt = acao.UpdatedAt;
        return Task.FromResult<ProximaAcao?>(existente);
    }

    public Task<bool> DeleteAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        var existente = _acoes.FirstOrDefault(a => a.Id == id && a.ObraId == obraId);
        if (existente is null)
        {
            return Task.FromResult(false);
        }

        Gravacoes++;
        _acoes.Remove(existente);
        return Task.FromResult(true);
    }
}
