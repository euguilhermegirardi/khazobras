using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

public interface IEmpresaRepository
{
    /// <summary>A unica linha de empresa, ou null se ainda nao foi cadastrada.</summary>
    Task<Empresa?> GetAsync(CancellationToken ct = default);

    /// <summary>Cria a linha (primeira escrita) ou atualiza a existente (id = 1). Devolve o registro salvo.</summary>
    Task<Empresa> UpsertAsync(Empresa empresa, CancellationToken ct = default);
}
