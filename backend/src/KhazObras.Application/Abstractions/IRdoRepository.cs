using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

/// <summary>
/// RDO por obra (tabela rdo, schema 012). Todo acesso leva o <c>obraId</c> e filtra por ele no SQL (inclusive atualizar e
/// remover). Nunca ligada a rota de cliente. As leituras preenchem <see cref="Rdo.CriadoPorNome"/> (LEFT JOIN users).
/// </summary>
public interface IRdoRepository
{
    /// <summary>Grava e devolve o RDO lido de volta. Lanca <see cref="RdoDataDuplicadaException"/> se (obra, data) ja existir.</summary>
    Task<Rdo> CreateAsync(Rdo rdo, CancellationToken ct = default);

    Task<Rdo?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default);

    /// <summary>
    /// Pagina da obra, <c>ORDER BY data DESC, id</c>, com filtro opcional de periodo (inclusivo nos dois lados).
    /// <paramref name="pageIndex"/> comeca em zero. Devolve a pagina e o total do filtro.
    /// </summary>
    Task<(IReadOnlyList<Rdo> Items, int TotalItems)> GetPagedAsync(
        Guid obraId, DateOnly? dataInicio, DateOnly? dataFim, int pageIndex, int pageSize, CancellationToken ct = default);

    /// <summary>Ja existe RDO desta obra nesta data (ignorando o <paramref name="ignorarId"/>, usado no PUT)?</summary>
    Task<bool> ExisteDataAsync(Guid obraId, DateOnly data, Guid? ignorarId, CancellationToken ct = default);

    /// <summary>
    /// Substitui os campos editaveis (nunca obra nem autor). Null se o RDO nao existe nesta obra. Lanca
    /// <see cref="RdoDataDuplicadaException"/> se a nova data ja for de outro RDO da obra.
    /// </summary>
    Task<Rdo?> UpdateAsync(Rdo rdo, CancellationToken ct = default);

    /// <summary>False se o RDO nao existe nesta obra.</summary>
    Task<bool> DeleteAsync(Guid obraId, Guid id, CancellationToken ct = default);
}
