using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>
/// Tabela proximas_acoes (schema 011), por obra. Todo acesso filtra por <c>obra_id</c> no SQL (inclusive atualizar e
/// remover). Nunca ligada a rota de cliente. A coluna <c>status</c> e TEXT com CHECK (nao e enum do Postgres): sem cast.
/// </summary>
public sealed class ProximaAcaoRepository : IProximaAcaoRepository
{
    private const string Colunas = @"
        id AS Id, obra_id AS ObraId, descricao AS Descricao, responsavel AS Responsavel, prazo AS Prazo,
        status AS Status, created_at AS CreatedAt, updated_at AS UpdatedAt";

    private readonly IDbConnectionFactory _connectionFactory;

    public ProximaAcaoRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<ProximaAcao> CreateAsync(ProximaAcao acao, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO proximas_acoes (id, obra_id, descricao, responsavel, prazo, status, created_at, updated_at)
            VALUES (@Id, @ObraId, @Descricao, @Responsavel, @Prazo, @Status, @CreatedAt, @UpdatedAt)";

        await connection.ExecuteAsync(new CommandDefinition(sql, ParametrosEscrita(acao, acao.CreatedAt), cancellationToken: ct));
        return acao;
    }

    public async Task<ProximaAcao?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT " + Colunas + " FROM proximas_acoes WHERE id = @Id AND obra_id = @ObraId";

        var row = await connection.QuerySingleOrDefaultAsync<Row>(
            new CommandDefinition(sql, new { Id = id, ObraId = obraId }, cancellationToken: ct));
        return row?.ToEntity();
    }

    public async Task<IReadOnlyList<ProximaAcao>> GetByObraIdAsync(Guid obraId, string? busca, string? status, int limite, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Obra, status e busca no SQL, parametrizados. ESCAPE '\' faz % e _ digitados valerem como texto literal.
        // Concluidas por ultimo (false < true), depois prazo crescente com os sem prazo no fim, depois created_at.
        const string sql = @"
            SELECT " + Colunas + @"
            FROM proximas_acoes
            WHERE obra_id = @ObraId
              AND (@Status::text IS NULL OR status = @Status)
              AND (@Busca::text IS NULL
                   OR descricao ILIKE @Busca ESCAPE '\'
                   OR responsavel ILIKE @Busca ESCAPE '\')
            ORDER BY (status = 'concluida') ASC, prazo ASC NULLS LAST, created_at ASC, id ASC
            LIMIT @Limite";

        var rows = await connection.QueryAsync<Row>(new CommandDefinition(
            sql, new { ObraId = obraId, Status = status, Busca = PadraoBusca(busca), Limite = limite }, cancellationToken: ct));
        return rows.Select(r => r.ToEntity()).ToList();
    }

    public async Task<ProximaAcao?> UpdateAsync(ProximaAcao acao, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            UPDATE proximas_acoes
            SET descricao = @Descricao, responsavel = @Responsavel, prazo = @Prazo, status = @Status, updated_at = @UpdatedAt
            WHERE id = @Id AND obra_id = @ObraId
            RETURNING " + Colunas;

        var row = await connection.QuerySingleOrDefaultAsync<Row>(
            new CommandDefinition(sql, ParametrosEscrita(acao, acao.CreatedAt), cancellationToken: ct));
        return row?.ToEntity();
    }

    public async Task<bool> DeleteAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "DELETE FROM proximas_acoes WHERE id = @Id AND obra_id = @ObraId";

        var afetadas = await connection.ExecuteAsync(
            new CommandDefinition(sql, new { Id = id, ObraId = obraId }, cancellationToken: ct));
        return afetadas > 0;
    }

    private static object ParametrosEscrita(ProximaAcao a, DateTime createdAt) => new
    {
        a.Id,
        a.ObraId,
        a.Descricao,
        a.Responsavel,
        Prazo = a.Prazo?.ToDateTime(TimeOnly.MinValue),
        a.Status,
        CreatedAt = createdAt,
        a.UpdatedAt
    };

    private static string? PadraoBusca(string? busca) =>
        string.IsNullOrEmpty(busca)
            ? null
            : "%" + busca.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_") + "%";

    private sealed class Row
    {
        public Guid Id { get; set; }
        public Guid ObraId { get; set; }
        public string Descricao { get; set; } = string.Empty;
        public string? Responsavel { get; set; }
        public DateTime? Prazo { get; set; }
        public string Status { get; set; } = ProximaAcao.Pendente;
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }

        public ProximaAcao ToEntity() => new()
        {
            Id = Id,
            ObraId = ObraId,
            Descricao = Descricao,
            Responsavel = Responsavel,
            Prazo = Prazo.HasValue ? DateOnly.FromDateTime(Prazo.Value) : null,
            Status = Status,
            CreatedAt = CreatedAt,
            UpdatedAt = UpdatedAt
        };
    }
}
