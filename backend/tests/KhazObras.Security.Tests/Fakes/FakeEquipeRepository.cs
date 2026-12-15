using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>Equipe em memoria (sem banco), ordenada por nome como o SQL.</summary>
public sealed class FakeEquipeRepository : IEquipeRepository
{
    private readonly List<EquipeMembro> _membros = [];

    public IReadOnlyList<EquipeMembro> Membros => _membros;

    public Task<IReadOnlyList<EquipeMembro>> GetAllAsync(CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<EquipeMembro>>(
            _membros.OrderBy(m => m.Nome, StringComparer.Ordinal).ToList());

    public Task<EquipeMembro?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
        Task.FromResult(_membros.FirstOrDefault(m => m.Id == id));

    public Task<EquipeMembro> CreateAsync(EquipeMembro membro, CancellationToken ct = default)
    {
        _membros.Add(membro);
        return Task.FromResult(membro);
    }

    public Task<EquipeMembro?> UpdateAsync(EquipeMembro membro, CancellationToken ct = default)
    {
        var existente = _membros.FirstOrDefault(m => m.Id == membro.Id);
        if (existente is null)
        {
            return Task.FromResult<EquipeMembro?>(null);
        }

        existente.Nome = membro.Nome;
        existente.Funcao = membro.Funcao;
        existente.Contato = membro.Contato;
        existente.ValorDiaria = membro.ValorDiaria;
        existente.Status = membro.Status;
        existente.UpdatedAt = membro.UpdatedAt;
        return Task.FromResult<EquipeMembro?>(existente);
    }

    public Task<bool> DeleteAsync(Guid id, CancellationToken ct = default) =>
        Task.FromResult(_membros.RemoveAll(m => m.Id == id) > 0);
}
