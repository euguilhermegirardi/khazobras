using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

/// <summary>
/// Filtros opcionais da listagem. <c>Busca</c> e texto literal (o repositorio escapa \, % e _). <c>Etapa</c> e o codigo
/// ja normalizado (minusculas) de uma etapa valida.
/// </summary>
public sealed record PipelineFiltro(string? Busca = null, string? Etapa = null);

public interface IPipelineRepository
{
    Task<Pipeline> CreateAsync(Pipeline pipeline, CancellationToken ct = default);
    Task<Pipeline?> GetByIdAsync(Guid id, CancellationToken ct = default);

    /// <summary>Mais recentes primeiro (created_at desc). Filtros aplicados no SQL.</summary>
    Task<IReadOnlyList<Pipeline>> GetAllAsync(PipelineFiltro filtro, CancellationToken ct = default);

    /// <summary>Null se a oportunidade nao existe.</summary>
    Task<Pipeline?> UpdateAsync(Pipeline pipeline, CancellationToken ct = default);

    /// <summary>False se nao existe.</summary>
    Task<bool> DeleteAsync(Guid id, CancellationToken ct = default);
}
