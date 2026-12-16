using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Pipeline em memoria (sem banco). Reproduz o SQL real: mais recentes primeiro (created_at desc, id desc), busca literal
/// sem diferenciar caixa so no nome, etapa por comparacao em minusculas.
/// </summary>
public sealed class FakePipelineRepository : IPipelineRepository
{
    private readonly List<Pipeline> _itens = [];

    public IReadOnlyList<Pipeline> Itens => _itens;

    /// <summary>Quantas escritas (criar, atualizar, remover) chegaram ao repositorio.</summary>
    public int Gravacoes { get; private set; }

    /// <summary>Dado inicial do cenario: nao conta como gravacao feita pela API.</summary>
    public void Semear(Pipeline item) => _itens.Add(item);

    public Task<Pipeline> CreateAsync(Pipeline pipeline, CancellationToken ct = default)
    {
        Gravacoes++;
        _itens.Add(pipeline);
        return Task.FromResult(pipeline);
    }

    public Task<Pipeline?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
        Task.FromResult(_itens.FirstOrDefault(p => p.Id == id));

    public Task<IReadOnlyList<Pipeline>> GetAllAsync(PipelineFiltro filtro, CancellationToken ct = default)
    {
        var consulta = _itens.AsEnumerable();

        if (!string.IsNullOrEmpty(filtro.Busca))
        {
            consulta = consulta.Where(p => p.NomeClientePotencial.Contains(filtro.Busca, StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrEmpty(filtro.Etapa))
        {
            consulta = consulta.Where(p => string.Equals(p.EtapaFunil.ToLowerInvariant(), filtro.Etapa, StringComparison.Ordinal));
        }

        return Task.FromResult<IReadOnlyList<Pipeline>>(
            consulta.OrderByDescending(p => p.CreatedAt).ThenByDescending(p => p.Id).ToList());
    }

    public Task<Pipeline?> UpdateAsync(Pipeline pipeline, CancellationToken ct = default)
    {
        var existente = _itens.FirstOrDefault(p => p.Id == pipeline.Id);
        if (existente is null)
        {
            return Task.FromResult<Pipeline?>(null);
        }

        Gravacoes++;
        existente.NomeClientePotencial = pipeline.NomeClientePotencial;
        existente.ValorEstimado = pipeline.ValorEstimado;
        existente.Probabilidade = pipeline.Probabilidade;
        existente.EtapaFunil = pipeline.EtapaFunil;
        existente.UpdatedAt = pipeline.UpdatedAt;
        return Task.FromResult<Pipeline?>(existente);
    }

    public Task<bool> DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var removido = _itens.RemoveAll(p => p.Id == id) > 0;
        if (removido)
        {
            Gravacoes++;
        }

        return Task.FromResult(removido);
    }
}
