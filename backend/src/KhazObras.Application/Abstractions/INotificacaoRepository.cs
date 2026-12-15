using KhazObras.Application.Dtos.Notificacoes;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

public interface INotificacaoRepository
{
    Task<Notificacao> CreateAsync(Notificacao notificacao);

    /// <summary>Grava todas as notificacoes numa unica conexao e transacao (tudo ou nada).</summary>
    Task CreateManyAsync(IReadOnlyList<Notificacao> notificacoes);

    /// <summary>
    /// Clientes (role client) ativos vinculados a obra, ordenados por nome. Unica fonte de "quem pode receber
    /// aviso desta obra": usada para validar o destinatario e para o envio em lote.
    /// </summary>
    Task<IReadOnlyList<DestinatarioResponse>> GetDestinatariosDaObraAsync(Guid obraId);

    Task<IReadOnlyList<Notificacao>> GetByUserIdAsync(Guid userId);
    Task MarkAsReadAsync(Guid id, Guid userId, DateTime lidaAt);
    Task<Notificacao?> GetByIdAsync(Guid id);
}
