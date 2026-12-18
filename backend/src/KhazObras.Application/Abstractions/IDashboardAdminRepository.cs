using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Application.Abstractions;

public interface IDashboardAdminRepository
{
    /// <summary>
    /// Dados do dashboard admin da obra numa unica ida ao banco (consultas agregadas, todas com WHERE obra_id).
    /// Null se a obra nao existir. O endpoint ja validou o acesso a ela.
    /// </summary>
    Task<DashboardAdminDados?> GetObraAsync(Guid obraId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Comparativo: no maximo <paramref name="limite"/> obras (ordem por nome), filtradas por status e busca no SQL, com uma
    /// consulta agregada por bloco (obras, etapas, lancamentos, medicoes), sem N+1. <c>Truncado</c> se havia mais que o limite.
    /// <paramref name="busca"/> e texto literal (o repositorio escapa \, % e _).
    /// </summary>
    Task<ComparativoDados> GetComparativoAsync(
        ObraStatus? status, string? busca, int limite, CancellationToken cancellationToken = default);
}
