using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Notificacoes;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Notificacoes;

namespace KhazObras.Application.Services;

public enum NotificacaoEnvioStatus
{
    Ok,

    /// <summary>Corpo invalido (lista de modulos fora da lista fechada, vazia ou com repetidos).</summary>
    CorpoInvalido,

    /// <summary>Destinatario nao e cliente ativo desta obra (mesma resposta para inexistente, inativo, outra role ou outra obra).</summary>
    DestinatarioInvalido,

    /// <summary>A obra nao tem nenhum cliente ativo vinculado: nada foi criado.</summary>
    SemClientes
}

public sealed record NotificacaoEnvioResult(
    NotificacaoEnvioStatus Status,
    NotificacaoResponse? Notificacao = null,
    int Enviadas = 0);

/// <summary>
/// Criacao de notificacoes. O chamador (endpoint) ja resolveu a obra (404) e autorizou o acesso (403) ANTES
/// de chamar qualquer metodo daqui. Nada e enviado por e-mail/WhatsApp: so a notificacao do sino (canal "app").
/// </summary>
public sealed class NotificacaoEnvioService
{
    private const string EntidadeAuditoria = "obra";
    private const string AcaoAuditoria = "notificacao_enviada";

    private readonly INotificacaoRepository _repository;
    private readonly LogAuditoriaService _auditoria;

    public NotificacaoEnvioService(INotificacaoRepository repository, LogAuditoriaService auditoria)
    {
        _repository = repository;
        _auditoria = auditoria;
    }

    /// <summary>Clientes ativos vinculados a obra (id e nome), ordenados por nome.</summary>
    public Task<IReadOnlyList<DestinatarioResponse>> GetDestinatariosAsync(Guid obraId) =>
        _repository.GetDestinatariosDaObraAsync(obraId);

    /// <summary>POST /notificacoes: uma notificacao para um destinatario que precisa ser cliente ativo da obra.</summary>
    public async Task<NotificacaoEnvioResult> CreateAsync(CreateNotificacaoRequest request, Guid atorId)
    {
        if (!NotificacaoModulos.TryNormalizar(request.Modulos, out var modulos, out _)
            || string.IsNullOrWhiteSpace(request.Canal)
            || request.Canal.Length > NotificacaoModulos.TamanhoMaximoCanal)
        {
            return new NotificacaoEnvioResult(NotificacaoEnvioStatus.CorpoInvalido);
        }

        var destinatarios = await _repository.GetDestinatariosDaObraAsync(request.ObraId);
        if (!destinatarios.Any(d => d.Id == request.UserId))
        {
            return new NotificacaoEnvioResult(NotificacaoEnvioStatus.DestinatarioInvalido);
        }

        var notificacao = NovaNotificacao(request.ObraId, request.UserId, modulos, request.Canal, DateTime.UtcNow);
        var created = await _repository.CreateAsync(notificacao);

        await RegistrarAuditoriaAsync(atorId, request.ObraId, modulos, 1);

        return new NotificacaoEnvioResult(NotificacaoEnvioStatus.Ok, ToResponse(created), 1);
    }

    /// <summary>POST /obras/{obraId}/notificacoes: uma notificacao (canal "app") para cada cliente ativo da obra.</summary>
    public async Task<NotificacaoEnvioResult> NotificarObraAsync(Guid obraId, NotificarObraRequest request, Guid atorId)
    {
        if (!NotificacaoModulos.TryNormalizar(request.Modulos, out var modulos, out _))
        {
            return new NotificacaoEnvioResult(NotificacaoEnvioStatus.CorpoInvalido);
        }

        var destinatarios = await _repository.GetDestinatariosDaObraAsync(obraId);
        if (destinatarios.Count == 0)
        {
            return new NotificacaoEnvioResult(NotificacaoEnvioStatus.SemClientes);
        }

        var agora = DateTime.UtcNow;
        var notificacoes = destinatarios
            .Select(d => NovaNotificacao(obraId, d.Id, modulos, NotificacaoModulos.CanalApp, agora))
            .ToList();

        await _repository.CreateManyAsync(notificacoes);

        await RegistrarAuditoriaAsync(atorId, obraId, modulos, notificacoes.Count);

        return new NotificacaoEnvioResult(NotificacaoEnvioStatus.Ok, Enviadas: notificacoes.Count);
    }

    private static Notificacao NovaNotificacao(Guid obraId, Guid userId, List<string> modulos, string canal, DateTime enviadoAt) => new()
    {
        Id = Guid.NewGuid(),
        ObraId = obraId,
        UserId = userId,
        Modulos = [.. modulos],
        Canal = canal,
        EnviadoAt = enviadoAt
    };

    // Detalhes: so modulos e quantidade de destinatarios (nenhum dado pessoal).
    private Task RegistrarAuditoriaAsync(Guid atorId, Guid obraId, List<string> modulos, int destinatarios) =>
        _auditoria.RegistrarAsync(
            atorId, AcaoAuditoria, EntidadeAuditoria, obraId,
            JsonSerializer.Serialize(new { modulos, destinatarios }));

    private static NotificacaoResponse ToResponse(Notificacao n) => new(
        n.Id, n.ObraId, n.UserId, n.Modulos, n.Canal, n.EnviadoAt, n.LidaAt);
}
