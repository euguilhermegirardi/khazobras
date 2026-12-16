using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Pipelines;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Pipelines;

namespace KhazObras.Application.Services;

public sealed class PipelineService
{
    private const string EntidadeAuditoria = "pipeline";

    private readonly IPipelineRepository _repository;
    private readonly IUserRepository _userRepository;
    private readonly LogAuditoriaService _auditoria;

    public PipelineService(IPipelineRepository repository, IUserRepository userRepository, LogAuditoriaService auditoria)
    {
        _repository = repository;
        _userRepository = userRepository;
        _auditoria = auditoria;
    }

    /// <summary>Usado pelo handler do GET para recusar (400) um filtro de etapa fora da lista.</summary>
    public static bool EtapaValida(string? etapa) => PipelineEtapas.EhValida(etapa);

    /// <summary>A etapa ja chega validada pelo handler (400 antes); aqui so vira codigo minusculo.</summary>
    public async Task<IReadOnlyList<PipelineResponse>> GetAllAsync(PipelineFiltro filtro, CancellationToken ct = default)
    {
        var limpo = new PipelineFiltro(EmpresaService.Limpar(filtro.Busca), PipelineEtapas.Normalizar(filtro.Etapa));
        var itens = await _repository.GetAllAsync(limpo, ct);
        return itens.Select(ToResponse).ToList();
    }

    public async Task<PipelineResponse?> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var item = await _repository.GetByIdAsync(id, ct);
        return item is null ? null : ToResponse(item);
    }

    public async Task<bool> ExisteAsync(Guid id, CancellationToken ct = default) =>
        await _repository.GetByIdAsync(id, ct) is not null;

    /// <summary>Ordem: ator existe (senao 401, pois a auditoria tem FK para users) -> grava -> audita so o id.</summary>
    public async Task<PipelineResultado> CreateAsync(CreatePipelineRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new PipelineResultado(PipelineStatus.AtorInexistente);
        }

        var agora = DateTime.UtcNow;
        var created = await _repository.CreateAsync(new Pipeline
        {
            Id = Guid.NewGuid(),
            NomeClientePotencial = request.NomeClientePotencial!.Trim(),
            ValorEstimado = request.ValorEstimado,
            Probabilidade = request.Probabilidade,
            EtapaFunil = PipelineEtapas.Normalizar(request.EtapaFunil)!,
            CreatedAt = agora,
            UpdatedAt = agora
        }, ct);

        // Auditoria so com o id (sem nome do cliente potencial, valor nem probabilidade).
        await _auditoria.RegistrarAsync(actorUserId, "pipeline_criado", EntidadeAuditoria, created.Id);

        return new PipelineResultado(PipelineStatus.Ok, ToResponse(created));
    }

    public async Task<PipelineResultado> UpdateAsync(Guid id, UpdatePipelineRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new PipelineResultado(PipelineStatus.AtorInexistente);
        }

        var updated = await _repository.UpdateAsync(new Pipeline
        {
            Id = id,
            NomeClientePotencial = request.NomeClientePotencial!.Trim(),
            ValorEstimado = request.ValorEstimado,
            Probabilidade = request.Probabilidade,
            EtapaFunil = PipelineEtapas.Normalizar(request.EtapaFunil)!,
            UpdatedAt = DateTime.UtcNow
        }, ct);

        if (updated is null)
        {
            return new PipelineResultado(PipelineStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "pipeline_atualizado", EntidadeAuditoria, id);
        return new PipelineResultado(PipelineStatus.Ok, ToResponse(updated));
    }

    public async Task<PipelineResultado> DeleteAsync(Guid id, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new PipelineResultado(PipelineStatus.AtorInexistente);
        }

        if (!await _repository.DeleteAsync(id, ct))
        {
            return new PipelineResultado(PipelineStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "pipeline_removido", EntidadeAuditoria, id);
        return new PipelineResultado(PipelineStatus.Ok);
    }

    private static PipelineResponse ToResponse(Pipeline p) =>
        new(p.Id, p.NomeClientePotencial, p.ValorEstimado, p.Probabilidade,
            PipelineEtapas.ParaResposta(p.EtapaFunil), p.CreatedAt, p.UpdatedAt);
}
