using System.Text.Json;
using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Notificacoes;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

public sealed class NotificacaoRepository : INotificacaoRepository
{
    private readonly IDbConnectionFactory _connectionFactory;

    public NotificacaoRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<Notificacao> CreateAsync(Notificacao notificacao)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO notificacoes (id, obra_id, user_id, modulos, canal, enviado_at)
            VALUES (@Id, @ObraId, @UserId, @Modulos::jsonb, @Canal, @EnviadoAt)";

        await connection.ExecuteAsync(sql, new
        {
            notificacao.Id,
            notificacao.ObraId,
            notificacao.UserId,
            Modulos = JsonSerializer.Serialize(notificacao.Modulos),
            notificacao.Canal,
            notificacao.EnviadoAt
        });

        return notificacao;
    }

    public async Task CreateManyAsync(IReadOnlyList<Notificacao> notificacoes)
    {
        if (notificacoes.Count == 0)
        {
            return;
        }

        using var connection = _connectionFactory.CreateConnection();
        using var transaction = connection.BeginTransaction();

        const string sql = @"
            INSERT INTO notificacoes (id, obra_id, user_id, modulos, canal, enviado_at)
            VALUES (@Id, @ObraId, @UserId, @Modulos::jsonb, @Canal, @EnviadoAt)";

        foreach (var notificacao in notificacoes)
        {
            await connection.ExecuteAsync(sql, new
            {
                notificacao.Id,
                notificacao.ObraId,
                notificacao.UserId,
                Modulos = JsonSerializer.Serialize(notificacao.Modulos),
                notificacao.Canal,
                notificacao.EnviadoAt
            }, transaction);
        }

        transaction.Commit();
    }

    public async Task<IReadOnlyList<DestinatarioResponse>> GetDestinatariosDaObraAsync(Guid obraId)
    {
        using var connection = _connectionFactory.CreateConnection();

        // So id e nome: nada de e-mail nem hash. Cliente ativo e vinculado a ESTA obra.
        const string sql = @"
            SELECT u.id AS Id, u.name AS Nome
            FROM user_obra uo
            JOIN users u ON u.id = uo.user_id
            WHERE uo.obra_id = @ObraId
              AND u.role = 'client'::user_role
              AND u.is_active = TRUE
            ORDER BY u.name, u.id";

        var rows = await connection.QueryAsync<DestinatarioRow>(sql, new { ObraId = obraId });
        return rows.Select(r => new DestinatarioResponse(r.Id, r.Nome)).ToList();
    }

    public async Task<IReadOnlyList<Notificacao>> GetByUserIdAsync(Guid userId)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            SELECT id, obra_id AS ObraId, user_id AS UserId, modulos::text AS ModulosJson,
                   canal, enviado_at AS EnviadoAt, lida_at AS LidaAt
            FROM notificacoes
            WHERE user_id = @UserId
            ORDER BY enviado_at DESC";

        var rows = await connection.QueryAsync<NotificacaoRow>(sql, new { UserId = userId });
        return rows.Select(r => r.ToEntity()).ToList();
    }

    public async Task MarkAsReadAsync(Guid id, Guid userId, DateTime lidaAt)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "UPDATE notificacoes SET lida_at = @LidaAt WHERE id = @Id AND user_id = @UserId";
        await connection.ExecuteAsync(sql, new { Id = id, UserId = userId, LidaAt = lidaAt });
    }

    public async Task<Notificacao?> GetByIdAsync(Guid id)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            SELECT id, obra_id AS ObraId, user_id AS UserId, modulos::text AS ModulosJson,
                canal, enviado_at AS EnviadoAt, lida_at AS LidaAt
            FROM notificacoes
            WHERE id = @Id";

        var row = await connection.QuerySingleOrDefaultAsync<NotificacaoRow>(sql, new { Id = id });
        return row?.ToEntity();
    }

    private sealed class DestinatarioRow
    {
        public Guid Id { get; set; }
        public string Nome { get; set; } = string.Empty;
    }

    private sealed class NotificacaoRow
    {
        public Guid Id { get; set; }
        public Guid ObraId { get; set; }
        public Guid UserId { get; set; }
        public string ModulosJson { get; set; } = "[]";
        public string Canal { get; set; } = string.Empty;
        public DateTime EnviadoAt { get; set; }
        public DateTime? LidaAt { get; set; }

        public Notificacao ToEntity() => new()
        {
            Id = Id,
            ObraId = ObraId,
            UserId = UserId,
            Modulos = JsonSerializer.Deserialize<List<string>>(ModulosJson) ?? [],
            Canal = Canal,
            EnviadoAt = EnviadoAt,
            LidaAt = LidaAt
        };
    }
}