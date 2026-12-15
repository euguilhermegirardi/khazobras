using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

public interface IEquipeRepository
{
    /// <summary>Todos os colaboradores, ordenados por nome.</summary>
    Task<IReadOnlyList<EquipeMembro>> GetAllAsync(CancellationToken ct = default);

    Task<EquipeMembro?> GetByIdAsync(Guid id, CancellationToken ct = default);

    Task<EquipeMembro> CreateAsync(EquipeMembro membro, CancellationToken ct = default);

    /// <summary>Atualiza todos os campos editaveis. Null se o id nao existe.</summary>
    Task<EquipeMembro?> UpdateAsync(EquipeMembro membro, CancellationToken ct = default);

    /// <summary>Remove o colaborador. False se o id nao existe.</summary>
    Task<bool> DeleteAsync(Guid id, CancellationToken ct = default);
}
