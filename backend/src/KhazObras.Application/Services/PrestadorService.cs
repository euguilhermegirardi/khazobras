using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Prestadores;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

/// <summary>
/// Prestadores por obra. O acesso a obra (404 da obra, <c>EnsureAccessAsync</c>) e decidido no endpoint, antes de
/// chamar este servico; aqui todo acesso a registro leva o <c>obraId</c>.
/// </summary>
public sealed class PrestadorService
{
    private const string EntidadeAuditoria = "prestador";

    private readonly IPrestadorRepository _repository;
    private readonly IUserRepository _userRepository;
    private readonly LogAuditoriaService _auditoria;

    public PrestadorService(IPrestadorRepository repository, IUserRepository userRepository, LogAuditoriaService auditoria)
    {
        _repository = repository;
        _userRepository = userRepository;
        _auditoria = auditoria;
    }

    public async Task<IReadOnlyList<PrestadorResponse>> GetByObraIdAsync(Guid obraId, string? busca, CancellationToken ct = default)
    {
        var prestadores = await _repository.GetByObraIdAsync(obraId, EmpresaService.Limpar(busca), ct);
        return prestadores.Select(ToResponse).ToList();
    }

    public async Task<PrestadorResponse?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        var prestador = await _repository.GetByIdAsync(obraId, id, ct);
        return prestador is null ? null : ToResponse(prestador);
    }

    public async Task<bool> ExisteAsync(Guid obraId, Guid id, CancellationToken ct = default) =>
        await _repository.GetByIdAsync(obraId, id, ct) is not null;

    /// <summary>Ordem: ator existe (senao 401, pois a auditoria tem FK para users) -> grava -> audita so o id.</summary>
    public async Task<PrestadorResultado> CreateAsync(Guid obraId, CreatePrestadorRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new PrestadorResultado(PrestadorStatus.AtorInexistente);
        }

        var agora = DateTime.UtcNow;
        var created = await _repository.CreateAsync(new Prestador
        {
            Id = Guid.NewGuid(),
            ObraId = obraId,
            Nome = request.Nome!.Trim(),
            Funcao = EmpresaService.Limpar(request.Funcao),
            ValorContrato = request.ValorContrato,
            CreatedAt = agora,
            UpdatedAt = agora
        }, ct);

        await _auditoria.RegistrarAsync(actorUserId, "prestador_criado", EntidadeAuditoria, created.Id);
        return new PrestadorResultado(PrestadorStatus.Ok, ToResponse(created));
    }

    public async Task<PrestadorResultado> UpdateAsync(Guid obraId, Guid id, UpdatePrestadorRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new PrestadorResultado(PrestadorStatus.AtorInexistente);
        }

        var updated = await _repository.UpdateAsync(new Prestador
        {
            Id = id,
            ObraId = obraId,
            Nome = request.Nome!.Trim(),
            Funcao = EmpresaService.Limpar(request.Funcao),
            ValorContrato = request.ValorContrato,
            UpdatedAt = DateTime.UtcNow
        }, ct);

        if (updated is null)
        {
            return new PrestadorResultado(PrestadorStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "prestador_atualizado", EntidadeAuditoria, id);
        return new PrestadorResultado(PrestadorStatus.Ok, ToResponse(updated));
    }

    public async Task<PrestadorResultado> DeleteAsync(Guid obraId, Guid id, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new PrestadorResultado(PrestadorStatus.AtorInexistente);
        }

        if (!await _repository.DeleteAsync(obraId, id, ct))
        {
            return new PrestadorResultado(PrestadorStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "prestador_removido", EntidadeAuditoria, id);
        return new PrestadorResultado(PrestadorStatus.Ok);
    }

    private static PrestadorResponse ToResponse(Prestador p) =>
        new(p.Id, p.ObraId, p.Nome, p.Funcao, p.ValorContrato, p.CreatedAt, p.UpdatedAt);
}
