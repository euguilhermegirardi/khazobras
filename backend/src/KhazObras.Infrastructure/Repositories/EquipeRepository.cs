using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>Tabela equipe_membros (schema 009). Modulo interno: nunca ligado a rota de cliente.</summary>
public sealed class EquipeRepository : IEquipeRepository
{
    private const string Colunas = @"
        id AS Id, nome AS Nome, funcao AS Funcao, contato AS Contato, valor_diaria AS ValorDiaria,
        status::text AS Status, created_at AS CreatedAt, updated_at AS UpdatedAt";

    private readonly IDbConnectionFactory _connectionFactory;

    public EquipeRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<IReadOnlyList<EquipeMembro>> GetAllAsync(CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT " + Colunas + " FROM equipe_membros ORDER BY nome ASC, id ASC";

        var rows = await connection.QueryAsync<Row>(new CommandDefinition(sql, cancellationToken: ct));
        return rows.Select(r => r.ToEntity()).ToList();
    }

    public async Task<EquipeMembro?> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT " + Colunas + " FROM equipe_membros WHERE id = @Id";

        var row = await connection.QuerySingleOrDefaultAsync<Row>(new CommandDefinition(sql, new { Id = id }, cancellationToken: ct));
        return row?.ToEntity();
    }

    public async Task<EquipeMembro> CreateAsync(EquipeMembro membro, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO equipe_membros (id, nome, funcao, contato, valor_diaria, status, created_at, updated_at)
            VALUES (@Id, @Nome, @Funcao, @Contato, @ValorDiaria, @Status::equipe_membro_status, @CreatedAt, @UpdatedAt)";

        await connection.ExecuteAsync(new CommandDefinition(sql, new
        {
            membro.Id,
            membro.Nome,
            membro.Funcao,
            membro.Contato,
            membro.ValorDiaria,
            Status = Snake(membro.Status),
            membro.CreatedAt,
            membro.UpdatedAt
        }, cancellationToken: ct));

        return membro;
    }

    public async Task<EquipeMembro?> UpdateAsync(EquipeMembro membro, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            UPDATE equipe_membros
            SET nome = @Nome, funcao = @Funcao, contato = @Contato, valor_diaria = @ValorDiaria,
                status = @Status::equipe_membro_status, updated_at = @UpdatedAt
            WHERE id = @Id
            RETURNING " + Colunas;

        var row = await connection.QuerySingleOrDefaultAsync<Row>(new CommandDefinition(sql, new
        {
            membro.Id,
            membro.Nome,
            membro.Funcao,
            membro.Contato,
            membro.ValorDiaria,
            Status = Snake(membro.Status),
            membro.UpdatedAt
        }, cancellationToken: ct));

        return row?.ToEntity();
    }

    public async Task<bool> DeleteAsync(Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "DELETE FROM equipe_membros WHERE id = @Id";

        var afetadas = await connection.ExecuteAsync(new CommandDefinition(sql, new { Id = id }, cancellationToken: ct));
        return afetadas > 0;
    }

    private static string Snake(EquipeMembroStatus status) => status.ToString().ToLowerInvariant();

    private sealed class Row
    {
        public Guid Id { get; set; }
        public string Nome { get; set; } = string.Empty;
        public string? Funcao { get; set; }
        public string? Contato { get; set; }
        public decimal? ValorDiaria { get; set; }
        public string Status { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }

        public EquipeMembro ToEntity() => new()
        {
            Id = Id,
            Nome = Nome,
            Funcao = Funcao,
            Contato = Contato,
            ValorDiaria = ValorDiaria,
            Status = Enum.Parse<EquipeMembroStatus>(Status, ignoreCase: true),
            CreatedAt = CreatedAt,
            UpdatedAt = UpdatedAt
        };
    }
}
