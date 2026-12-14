using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Users;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

public sealed class UserObraRepository : IUserObraRepository
{
    private readonly IDbConnectionFactory _connectionFactory;

    public UserObraRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<bool> LinkAsync(Guid userId, Guid obraId)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO user_obra (user_id, obra_id, created_at)
            VALUES (@UserId, @ObraId, @CreatedAt)
            ON CONFLICT (user_id, obra_id) DO NOTHING";

        var linhas = await connection.ExecuteAsync(sql, new { UserId = userId, ObraId = obraId, CreatedAt = DateTime.UtcNow });
        return linhas > 0;
    }

    public async Task<bool> UnlinkAsync(Guid userId, Guid obraId)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "DELETE FROM user_obra WHERE user_id = @UserId AND obra_id = @ObraId";
        var linhas = await connection.ExecuteAsync(sql, new { UserId = userId, ObraId = obraId });
        return linhas > 0;
    }

    public async Task<bool> HasAccessAsync(Guid userId, Guid obraId)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT COUNT(1) FROM user_obra WHERE user_id = @UserId AND obra_id = @ObraId";
        var count = await connection.ExecuteScalarAsync<int>(sql, new { UserId = userId, ObraId = obraId });
        return count > 0;
    }

    public async Task<IReadOnlyList<Guid>> GetObraIdsForUserAsync(Guid userId)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT obra_id FROM user_obra WHERE user_id = @UserId";
        var rows = await connection.QueryAsync<Guid>(sql, new { UserId = userId });
        return rows.ToList();
    }

    public async Task<IReadOnlyList<UserObraResumoResponse>> GetObrasForUserAsync(Guid userId)
    {
        using var connection = _connectionFactory.CreateConnection();

        // So id e nome da obra: nenhum valor financeiro sai daqui.
        const string sql = @"
            SELECT o.id AS Id, o.nome AS Nome
            FROM user_obra uo
            JOIN obras o ON o.id = uo.obra_id
            WHERE uo.user_id = @UserId
            ORDER BY o.nome";

        var rows = await connection.QueryAsync<ObraResumoRow>(sql, new { UserId = userId });
        return rows.Select(r => new UserObraResumoResponse(r.Id, r.Nome)).ToList();
    }

    private sealed class ObraResumoRow
    {
        public Guid Id { get; set; }
        public string Nome { get; set; } = string.Empty;
    }
}
