using System.Text.Json;
using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;
using Npgsql;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>
/// Tabela rdo (schema 012), por obra. Todo acesso filtra por <c>obra_id</c> no SQL (inclusive atualizar e remover). Nunca
/// ligada a rota de cliente. Clima e condicao sao TEXT com CHECK (nao sao enums do Postgres): sem cast. A equipe e JSONB:
/// gravada com <c>::jsonb</c> e lida como texto. O nome do autor vem de LEFT JOIN users (so leitura).
/// </summary>
public sealed class RdoRepository : IRdoRepository
{
    private const string Colunas = @"
        r.id AS Id, r.obra_id AS ObraId, r.data AS Data, r.clima_manha AS ClimaManha, r.clima_tarde AS ClimaTarde,
        r.condicao_trabalho AS CondicaoTrabalho, r.equipe::text AS EquipeJson, r.servicos_executados AS ServicosExecutados,
        r.ocorrencias AS Ocorrencias, r.observacoes AS Observacoes, r.created_by_user_id AS CreatedByUserId,
        u.name AS CriadoPorNome, r.created_at AS CreatedAt, r.updated_at AS UpdatedAt";

    private static readonly JsonSerializerOptions JsonOpcoes = new() { PropertyNameCaseInsensitive = true };

    private readonly IDbConnectionFactory _connectionFactory;

    public RdoRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<Rdo> CreateAsync(Rdo rdo, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO rdo (id, obra_id, data, clima_manha, clima_tarde, condicao_trabalho, equipe, servicos_executados,
                             ocorrencias, observacoes, created_by_user_id, created_at, updated_at)
            VALUES (@Id, @ObraId, @Data, @ClimaManha, @ClimaTarde, @CondicaoTrabalho, @Equipe::jsonb, @ServicosExecutados,
                    @Ocorrencias, @Observacoes, @CreatedByUserId, @CreatedAt, @UpdatedAt)";

        try
        {
            await connection.ExecuteAsync(new CommandDefinition(sql, ParametrosEscrita(rdo), cancellationToken: ct));
        }
        catch (PostgresException ex) when (ex.SqlState == "23505")
        {
            // UNIQUE (obra_id, data): corrida entre dois pedidos para o mesmo dia.
            throw new RdoDataDuplicadaException();
        }

        return (await LerAsync(connection, rdo.ObraId, rdo.Id, ct))!;
    }

    public async Task<Rdo?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();
        return await LerAsync(connection, obraId, id, ct);
    }

    public async Task<(IReadOnlyList<Rdo> Items, int TotalItems)> GetPagedAsync(
        Guid obraId, DateOnly? dataInicio, DateOnly? dataFim, int pageIndex, int pageSize, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Obra e periodo no SQL, parametrizados. Ordem estavel: data mais nova primeiro, desempate por id.
        const string filtro = @"
            WHERE r.obra_id = @ObraId
              AND (@DataInicio::date IS NULL OR r.data >= @DataInicio::date)
              AND (@DataFim::date IS NULL OR r.data <= @DataFim::date)";

        var parametros = new
        {
            ObraId = obraId,
            DataInicio = dataInicio?.ToDateTime(TimeOnly.MinValue),
            DataFim = dataFim?.ToDateTime(TimeOnly.MinValue),
            PageSize = pageSize,
            Offset = (long)pageIndex * pageSize
        };

        const string countSql = "SELECT COUNT(*) FROM rdo r " + filtro;
        var total = await connection.ExecuteScalarAsync<int>(new CommandDefinition(countSql, parametros, cancellationToken: ct));

        const string pageSql = @"
            SELECT " + Colunas + @"
            FROM rdo r
            LEFT JOIN users u ON u.id = r.created_by_user_id " + filtro + @"
            ORDER BY r.data DESC, r.id
            LIMIT @PageSize OFFSET @Offset";

        var rows = await connection.QueryAsync<Row>(new CommandDefinition(pageSql, parametros, cancellationToken: ct));
        return (rows.Select(r => r.ToEntity()).ToList(), total);
    }

    public async Task<bool> ExisteDataAsync(Guid obraId, DateOnly data, Guid? ignorarId, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            SELECT EXISTS (
                SELECT 1 FROM rdo
                WHERE obra_id = @ObraId AND data = @Data AND (@IgnorarId::uuid IS NULL OR id <> @IgnorarId::uuid))";

        return await connection.ExecuteScalarAsync<bool>(new CommandDefinition(
            sql, new { ObraId = obraId, Data = data.ToDateTime(TimeOnly.MinValue), IgnorarId = ignorarId }, cancellationToken: ct));
    }

    public async Task<Rdo?> UpdateAsync(Rdo rdo, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Nunca troca obra_id nem o autor; o filtro por obra_id impede mexer em RDO de outra obra.
        const string sql = @"
            UPDATE rdo
            SET data = @Data, clima_manha = @ClimaManha, clima_tarde = @ClimaTarde, condicao_trabalho = @CondicaoTrabalho,
                equipe = @Equipe::jsonb, servicos_executados = @ServicosExecutados, ocorrencias = @Ocorrencias,
                observacoes = @Observacoes, updated_at = @UpdatedAt
            WHERE id = @Id AND obra_id = @ObraId";

        int afetadas;
        try
        {
            afetadas = await connection.ExecuteAsync(new CommandDefinition(sql, ParametrosEscrita(rdo), cancellationToken: ct));
        }
        catch (PostgresException ex) when (ex.SqlState == "23505")
        {
            throw new RdoDataDuplicadaException();
        }

        return afetadas == 0 ? null : await LerAsync(connection, rdo.ObraId, rdo.Id, ct);
    }

    public async Task<bool> DeleteAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "DELETE FROM rdo WHERE id = @Id AND obra_id = @ObraId";

        var afetadas = await connection.ExecuteAsync(
            new CommandDefinition(sql, new { Id = id, ObraId = obraId }, cancellationToken: ct));
        return afetadas > 0;
    }

    private static async Task<Rdo?> LerAsync(System.Data.IDbConnection connection, Guid obraId, Guid id, CancellationToken ct)
    {
        const string sql = "SELECT " + Colunas + @"
            FROM rdo r
            LEFT JOIN users u ON u.id = r.created_by_user_id
            WHERE r.id = @Id AND r.obra_id = @ObraId";

        var row = await connection.QuerySingleOrDefaultAsync<Row>(
            new CommandDefinition(sql, new { Id = id, ObraId = obraId }, cancellationToken: ct));
        return row?.ToEntity();
    }

    private static object ParametrosEscrita(Rdo r) => new
    {
        r.Id,
        r.ObraId,
        Data = r.Data.ToDateTime(TimeOnly.MinValue),
        r.ClimaManha,
        r.ClimaTarde,
        r.CondicaoTrabalho,
        Equipe = JsonSerializer.Serialize(r.Equipe.Select(i => new { funcao = i.Funcao, quantidade = i.Quantidade })),
        r.ServicosExecutados,
        r.Ocorrencias,
        r.Observacoes,
        r.CreatedByUserId,
        r.CreatedAt,
        r.UpdatedAt
    };

    private sealed record EquipeItemJson(string Funcao, int Quantidade);

    private sealed class Row
    {
        public Guid Id { get; set; }
        public Guid ObraId { get; set; }
        public DateTime Data { get; set; }
        public string ClimaManha { get; set; } = Rdo.ClimaSol;
        public string ClimaTarde { get; set; } = Rdo.ClimaSol;
        public string CondicaoTrabalho { get; set; } = Rdo.CondicaoNormal;
        public string EquipeJson { get; set; } = "[]";
        public string ServicosExecutados { get; set; } = string.Empty;
        public string? Ocorrencias { get; set; }
        public string? Observacoes { get; set; }
        public Guid? CreatedByUserId { get; set; }
        public string? CriadoPorNome { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }

        public Rdo ToEntity() => new()
        {
            Id = Id,
            ObraId = ObraId,
            Data = DateOnly.FromDateTime(Data),
            ClimaManha = ClimaManha,
            ClimaTarde = ClimaTarde,
            CondicaoTrabalho = CondicaoTrabalho,
            Equipe = (JsonSerializer.Deserialize<List<EquipeItemJson>>(EquipeJson, JsonOpcoes) ?? [])
                .Select(i => new RdoEquipeItem(i.Funcao, i.Quantidade))
                .ToList(),
            ServicosExecutados = ServicosExecutados,
            Ocorrencias = Ocorrencias,
            Observacoes = Observacoes,
            CreatedByUserId = CreatedByUserId,
            CriadoPorNome = CriadoPorNome,
            CreatedAt = CreatedAt,
            UpdatedAt = UpdatedAt
        };
    }
}
