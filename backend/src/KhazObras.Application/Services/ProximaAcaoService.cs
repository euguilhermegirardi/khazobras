using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.ProximasAcoes;
using KhazObras.Application.Validators;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

/// <summary>
/// Proximas acoes por obra. O acesso a obra (404 da obra, <c>EnsureAccessAsync</c>) e decidido no endpoint, antes de chamar
/// este servico; aqui todo acesso leva o <c>obraId</c>. "Atrasada" e calculada aqui (nao no SQL) com o "hoje" de Sao Paulo.
/// </summary>
public sealed class ProximaAcaoService
{
    private const string Entidade = "proxima_acao";

    /// <summary>Teto de acoes devolvidas na listagem (sem paginacao).</summary>
    public const int LimiteLista = 500;

    // America/Sao_Paulo sem horario de verao desde 2019: o "hoje" e a data UTC menos 3h (mesma regra do dashboard do cliente).
    private static readonly TimeSpan OffsetSaoPaulo = TimeSpan.FromHours(-3);

    private readonly IProximaAcaoRepository _repository;
    private readonly IUserRepository _userRepository;
    private readonly LogAuditoriaService _auditoria;
    private readonly TimeProvider _timeProvider;

    public ProximaAcaoService(
        IProximaAcaoRepository repository,
        IUserRepository userRepository,
        LogAuditoriaService auditoria,
        TimeProvider timeProvider)
    {
        _repository = repository;
        _userRepository = userRepository;
        _auditoria = auditoria;
        _timeProvider = timeProvider;
    }

    /// <summary>Atrasada: tem prazo, o prazo ja passou (estritamente antes de hoje) e a acao nao esta concluida.</summary>
    public static bool CalcularAtrasada(DateOnly? prazo, string status, DateOnly hoje) =>
        prazo is not null && prazo.Value < hoje && status != ProximaAcao.Concluida;

    /// <summary>
    /// Interpreta o filtro <c>status</c> da listagem: vazio = sem filtro. Devolve false se o texto nao e um status valido.
    /// </summary>
    public static bool TryParseFiltroStatus(string? texto, out string? status)
    {
        status = null;
        if (string.IsNullOrWhiteSpace(texto))
        {
            return true;
        }

        status = ProximaAcaoStatusRegras.Normalizar(texto);
        return status is not null;
    }

    public async Task<IReadOnlyList<ProximaAcaoResponse>> GetByObraIdAsync(Guid obraId, string? busca, string? status, CancellationToken ct = default)
    {
        var acoes = await _repository.GetByObraIdAsync(obraId, EmpresaService.Limpar(busca), status, LimiteLista, ct);
        var hoje = Hoje();
        return acoes.Select(a => ToResponse(a, hoje)).ToList();
    }

    public async Task<ProximaAcaoResponse?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        var acao = await _repository.GetByIdAsync(obraId, id, ct);
        return acao is null ? null : ToResponse(acao, Hoje());
    }

    public async Task<bool> ExisteAsync(Guid obraId, Guid id, CancellationToken ct = default) =>
        await _repository.GetByIdAsync(obraId, id, ct) is not null;

    /// <summary>Ordem: ator existe (senao 401, pois a auditoria tem FK para users) -> grava -> audita so o id.</summary>
    public async Task<ProximaAcaoResultado> CreateAsync(Guid obraId, CreateProximaAcaoRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new ProximaAcaoResultado(ProximaAcaoStatus.AtorInexistente);
        }

        var agora = DateTime.UtcNow;
        var created = await _repository.CreateAsync(new ProximaAcao
        {
            Id = Guid.NewGuid(),
            ObraId = obraId,
            Descricao = request.Descricao!.Trim(),
            Responsavel = EmpresaService.Limpar(request.Responsavel),
            Prazo = request.Prazo,
            Status = request.Status is null ? ProximaAcao.Pendente : ProximaAcaoStatusRegras.Normalizar(request.Status)!,
            CreatedAt = agora,
            UpdatedAt = agora
        }, ct);

        await _auditoria.RegistrarAsync(actorUserId, "proxima_acao_criada", Entidade, created.Id);
        return new ProximaAcaoResultado(ProximaAcaoStatus.Ok, ToResponse(created, Hoje()));
    }

    public async Task<ProximaAcaoResultado> UpdateAsync(Guid obraId, Guid id, UpdateProximaAcaoRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new ProximaAcaoResultado(ProximaAcaoStatus.AtorInexistente);
        }

        var updated = await _repository.UpdateAsync(new ProximaAcao
        {
            Id = id,
            ObraId = obraId,
            Descricao = request.Descricao!.Trim(),
            Responsavel = EmpresaService.Limpar(request.Responsavel),
            Prazo = request.Prazo,
            Status = ProximaAcaoStatusRegras.Normalizar(request.Status)!,
            UpdatedAt = DateTime.UtcNow
        }, ct);

        if (updated is null)
        {
            return new ProximaAcaoResultado(ProximaAcaoStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "proxima_acao_atualizada", Entidade, id);
        return new ProximaAcaoResultado(ProximaAcaoStatus.Ok, ToResponse(updated, Hoje()));
    }

    public async Task<ProximaAcaoResultado> DeleteAsync(Guid obraId, Guid id, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new ProximaAcaoResultado(ProximaAcaoStatus.AtorInexistente);
        }

        if (!await _repository.DeleteAsync(obraId, id, ct))
        {
            return new ProximaAcaoResultado(ProximaAcaoStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "proxima_acao_removida", Entidade, id);
        return new ProximaAcaoResultado(ProximaAcaoStatus.Ok);
    }

    private DateOnly Hoje() =>
        DateOnly.FromDateTime(_timeProvider.GetUtcNow().UtcDateTime.Add(OffsetSaoPaulo));

    private static ProximaAcaoResponse ToResponse(ProximaAcao a, DateOnly hoje) =>
        new(
            a.Id,
            a.ObraId,
            a.Descricao,
            a.Responsavel,
            a.Prazo,
            ProximaAcaoStatusRegras.ParaResposta(a.Status),
            CalcularAtrasada(a.Prazo, a.Status, hoje),
            a.CreatedAt,
            a.UpdatedAt);
}
