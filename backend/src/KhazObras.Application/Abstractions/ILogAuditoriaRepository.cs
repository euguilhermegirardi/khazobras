using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

public interface ILogAuditoriaRepository
{
    /// <summary>Maximo de acoes distintas devolvidas por <see cref="GetOpcoesAsync"/>.</summary>
    public const int MaxOpcoesAcoes = 500;

    /// <summary>Maximo de entidades distintas devolvidas por <see cref="GetOpcoesAsync"/>.</summary>
    public const int MaxOpcoesEntidades = 200;

    Task<LogAuditoria> CreateAsync(LogAuditoria log);
    Task<IReadOnlyList<LogAuditoria>> GetByEntidadeAsync(string entidade, Guid entidadeId);

    /// <summary>
    /// Listagem geral paginada (mais recente primeiro, desempate por id decrescente) com o nome e o e-mail de quem agiu.
    /// Todos os filtros no SQL. <paramref name="pageIndex"/> base zero.
    /// </summary>
    Task<(IReadOnlyList<LogAuditoriaItem> Items, int TotalItems)> GetPagedAsync(
        LogAuditoriaFiltro filtro, int pageIndex, int pageSize, CancellationToken ct = default);

    Task<LogAuditoriaOpcoes> GetOpcoesAsync(CancellationToken ct = default);
}
