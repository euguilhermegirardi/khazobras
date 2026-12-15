using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

/// <summary>Filtros opcionais da listagem. <c>Busca</c> e texto literal (o repositorio escapa % e _).</summary>
public sealed record FornecedorFiltro(string? Busca = null, bool? Ativo = null, string? Categoria = null);

public interface IFornecedorRepository
{
    Task<Fornecedor> CreateAsync(Fornecedor fornecedor, CancellationToken ct = default);
    Task<Fornecedor?> GetByIdAsync(Guid id, CancellationToken ct = default);

    /// <summary>Ordenado por nome. Filtros aplicados no SQL.</summary>
    Task<IReadOnlyList<Fornecedor>> GetAllAsync(FornecedorFiltro filtro, CancellationToken ct = default);

    /// <summary>Ja existe fornecedor com este CNPJ/CPF (comparando so digitos), fora <paramref name="ignorarId"/>?</summary>
    Task<bool> ExisteDocumentoAsync(string digitos, Guid? ignorarId, CancellationToken ct = default);

    /// <summary>Null se o fornecedor nao existe.</summary>
    Task<Fornecedor?> UpdateAsync(Fornecedor fornecedor, CancellationToken ct = default);

    /// <summary>False se nao existe.</summary>
    Task<bool> DeleteAsync(Guid id, CancellationToken ct = default);
}
