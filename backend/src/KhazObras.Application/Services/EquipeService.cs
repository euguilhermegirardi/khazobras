using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Administracao;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Application.Services;

public sealed class EquipeService
{
    private const string EntidadeAuditoria = "equipe_membro";

    private readonly IEquipeRepository _repository;
    private readonly LogAuditoriaService _auditoria;

    public EquipeService(IEquipeRepository repository, LogAuditoriaService auditoria)
    {
        _repository = repository;
        _auditoria = auditoria;
    }

    public async Task<IReadOnlyList<EquipeMembroResponse>> GetAllAsync(CancellationToken ct = default)
    {
        var membros = await _repository.GetAllAsync(ct);
        return membros.Select(ToResponse).ToList();
    }

    public async Task<bool> ExisteAsync(Guid id, CancellationToken ct = default) =>
        await _repository.GetByIdAsync(id, ct) is not null;

    public async Task<EquipeMembroResponse> CreateAsync(CreateEquipeMembroRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        var agora = DateTime.UtcNow;
        var created = await _repository.CreateAsync(new EquipeMembro
        {
            Id = Guid.NewGuid(),
            Nome = request.Nome!.Trim(),
            Funcao = EmpresaService.Limpar(request.Funcao),
            Contato = EmpresaService.Limpar(request.Contato),
            ValorDiaria = request.ValorDiaria,
            Status = request.Status is null ? EquipeMembroStatus.Ativo : ParseStatus(request.Status),
            CreatedAt = agora,
            UpdatedAt = agora
        }, ct);

        // Auditoria so com o id (sem nome, contato nem valor da diaria).
        await _auditoria.RegistrarAsync(actorUserId, "equipe_criada", EntidadeAuditoria, created.Id);

        return ToResponse(created);
    }

    /// <summary>Null se o colaborador nao existe (404).</summary>
    public async Task<EquipeMembroResponse?> UpdateAsync(Guid id, UpdateEquipeMembroRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        var updated = await _repository.UpdateAsync(new EquipeMembro
        {
            Id = id,
            Nome = request.Nome!.Trim(),
            Funcao = EmpresaService.Limpar(request.Funcao),
            Contato = EmpresaService.Limpar(request.Contato),
            ValorDiaria = request.ValorDiaria,
            Status = ParseStatus(request.Status!),
            UpdatedAt = DateTime.UtcNow
        }, ct);

        if (updated is null)
        {
            return null;
        }

        await _auditoria.RegistrarAsync(actorUserId, "equipe_atualizada", EntidadeAuditoria, id);
        return ToResponse(updated);
    }

    /// <summary>False se o colaborador nao existe (404).</summary>
    public async Task<bool> DeleteAsync(Guid id, Guid actorUserId, CancellationToken ct = default)
    {
        if (!await _repository.DeleteAsync(id, ct))
        {
            return false;
        }

        await _auditoria.RegistrarAsync(actorUserId, "equipe_removida", EntidadeAuditoria, id);
        return true;
    }

    private static EquipeMembroStatus ParseStatus(string status) =>
        Enum.Parse<EquipeMembroStatus>(status, ignoreCase: true);

    private static EquipeMembroResponse ToResponse(EquipeMembro m) => new(
        m.Id, m.Nome, m.Funcao, m.Contato, m.ValorDiaria, m.Status.ToString(), m.CreatedAt, m.UpdatedAt);
}
