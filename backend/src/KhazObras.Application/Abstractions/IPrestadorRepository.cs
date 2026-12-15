using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

/// <summary>
/// Prestadores sao por obra: toda leitura e escrita de um registro filtra tambem por <c>obra_id</c> no SQL
/// (id de outra obra = nao encontrado).
/// </summary>
public interface IPrestadorRepository
{
    Task<Prestador> CreateAsync(Prestador prestador, CancellationToken ct = default);
    Task<Prestador?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default);

    /// <summary>Ordenado por nome. <paramref name="busca"/> ja aparada (nome ou funcao, texto literal) ou nula.</summary>
    Task<IReadOnlyList<Prestador>> GetByObraIdAsync(Guid obraId, string? busca, CancellationToken ct = default);

    /// <summary>Substitui nome, funcao e valor do registro da obra (<c>prestador.ObraId</c>). Null se nao existe nela.</summary>
    Task<Prestador?> UpdateAsync(Prestador prestador, CancellationToken ct = default);

    Task<bool> DeleteAsync(Guid obraId, Guid id, CancellationToken ct = default);
}
