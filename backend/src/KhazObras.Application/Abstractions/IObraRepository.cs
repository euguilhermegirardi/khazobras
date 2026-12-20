using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

public interface IObraRepository
{
    Task<Obra> CreateAsync(Obra obra);
    Task<Obra?> GetByIdAsync(Guid id);
    Task<(IReadOnlyList<Obra> Items, int TotalItems)> GetPagedAsync(int pageIndex, int pageSize);

    /// <summary>Obras vinculadas ao usuario em user_obra (visibilidade no SQL), mais novas primeiro.</summary>
    Task<(IReadOnlyList<Obra> Items, int TotalItems)> GetPagedByUserAsync(Guid userId, int pageIndex, int pageSize);

    /// <summary>
    /// Substitui nome, endereco, valor, datas e status (<c>WHERE id = @Id</c>) e atualiza <c>updated_at</c>; nao mexe em
    /// <c>created_at</c>. Devolve a linha gravada, ou null se a obra nao existe.
    /// </summary>
    Task<Obra?> UpdateAsync(Obra obra);
}
