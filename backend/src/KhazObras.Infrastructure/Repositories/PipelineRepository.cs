using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>
/// Tabela pipeline (schema 006, sem mudanca de schema). Cadastro global: sem escopo de obra, nunca ligado a rota
/// de cliente (valor estimado e probabilidade sao internos). <c>etapa_funil</c> guarda o codigo em minusculas; dado
/// antigo em outra caixa ainda casa no filtro (comparacao por <c>lower()</c>).
/// </summary>
public sealed class PipelineRepository : IPipelineRepository
{
    private const string Colunas = @"
        id AS Id, nome_cliente_potencial AS NomeClientePotencial, valor_estimado AS ValorEstimado,
        probabilidade AS Probabilidade, etapa_funil AS EtapaFunil, created_at AS CreatedAt, updated_at AS UpdatedAt";

    private readonly IDbConnectionFactory _connectionFactory;

    public PipelineRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<Pipeline> CreateAsync(Pipeline pipeline, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO pipeline (id, nome_cliente_potencial, valor_estimado, probabilidade, etapa_funil, created_at, updated_at)
            VALUES (@Id, @NomeClientePotencial, @ValorEstimado, @Probabilidade, @EtapaFunil, @CreatedAt, @UpdatedAt)";

        await connection.ExecuteAsync(new CommandDefinition(sql, pipeline, cancellationToken: ct));
        return pipeline;
    }

    public async Task<Pipeline?> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT " + Colunas + " FROM pipeline WHERE id = @Id";

        return await connection.QuerySingleOrDefaultAsync<Pipeline>(
            new CommandDefinition(sql, new { Id = id }, cancellationToken: ct));
    }

    public async Task<IReadOnlyList<Pipeline>> GetAllAsync(PipelineFiltro filtro, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Todos os filtros no SQL, parametrizados. ESCAPE '\' faz \, % e _ digitados valerem como texto literal.
        const string sql = @"
            SELECT " + Colunas + @"
            FROM pipeline
            WHERE (@Busca::text IS NULL OR nome_cliente_potencial ILIKE @Busca ESCAPE '\')
              AND (@Etapa::text IS NULL OR lower(etapa_funil) = @Etapa)
            ORDER BY created_at DESC, id DESC";

        var rows = await connection.QueryAsync<Pipeline>(new CommandDefinition(sql, new
        {
            Busca = PadraoBusca(filtro.Busca),
            filtro.Etapa
        }, cancellationToken: ct));

        return rows.ToList();
    }

    public async Task<Pipeline?> UpdateAsync(Pipeline pipeline, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            UPDATE pipeline
            SET nome_cliente_potencial = @NomeClientePotencial, valor_estimado = @ValorEstimado,
                probabilidade = @Probabilidade, etapa_funil = @EtapaFunil, updated_at = @UpdatedAt
            WHERE id = @Id
            RETURNING " + Colunas;

        return await connection.QuerySingleOrDefaultAsync<Pipeline>(new CommandDefinition(sql, new
        {
            pipeline.Id,
            pipeline.NomeClientePotencial,
            pipeline.ValorEstimado,
            pipeline.Probabilidade,
            pipeline.EtapaFunil,
            pipeline.UpdatedAt
        }, cancellationToken: ct));
    }

    public async Task<bool> DeleteAsync(Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Nenhuma tabela referencia pipeline (schemas 001..010): exclusao definitiva.
        const string sql = "DELETE FROM pipeline WHERE id = @Id";

        var afetadas = await connection.ExecuteAsync(new CommandDefinition(sql, new { Id = id }, cancellationToken: ct));
        return afetadas > 0;
    }

    private static string? PadraoBusca(string? busca) =>
        string.IsNullOrEmpty(busca)
            ? null
            : "%" + busca.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_") + "%";
}
