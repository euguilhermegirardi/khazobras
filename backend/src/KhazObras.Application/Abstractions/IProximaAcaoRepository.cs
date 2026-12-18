using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

/// <summary>
/// Proximas acoes por obra (tabela proximas_acoes, schema 011). Todo acesso leva o <c>obraId</c> e filtra por ele no SQL.
/// Nunca ligada a rota de cliente.
/// </summary>
public interface IProximaAcaoRepository
{
    Task<ProximaAcao> CreateAsync(ProximaAcao acao, CancellationToken ct = default);

    Task<ProximaAcao?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default);

    /// <summary>
    /// Ordem: concluidas por ultimo, depois prazo crescente (sem prazo no fim), depois created_at. No maximo
    /// <paramref name="limite"/>. <paramref name="busca"/> e texto literal (descricao ou responsavel); <paramref name="status"/>
    /// e o valor do banco (snake_case) ou null.
    /// </summary>
    Task<IReadOnlyList<ProximaAcao>> GetByObraIdAsync(Guid obraId, string? busca, string? status, int limite, CancellationToken ct = default);

    /// <summary>Substitui descricao, responsavel, prazo e status. Null se a acao nao existe nesta obra.</summary>
    Task<ProximaAcao?> UpdateAsync(ProximaAcao acao, CancellationToken ct = default);

    /// <summary>False se a acao nao existe nesta obra.</summary>
    Task<bool> DeleteAsync(Guid obraId, Guid id, CancellationToken ct = default);
}
