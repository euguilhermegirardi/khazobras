using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

public interface IRentabilidadeRepository
{
    /// <summary>
    /// Valor faturado (medicoes invoice_issued) e recebido (pagamentos dos contratos) da obra, numa ida ao banco, com
    /// todas as consultas presas a obra_id. O endpoint ja validou o acesso. Custo e medido vem do
    /// <see cref="IDashboardAdminRepository"/> (uma unica definicao).
    /// </summary>
    Task<RentabilidadeReceitaDados> GetReceitaAsync(Guid obraId, CancellationToken cancellationToken = default);
}
