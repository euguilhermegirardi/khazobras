using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>
/// Tabela prestadores (schema 006), por obra. Todo acesso a um registro filtra por <c>obra_id</c> no SQL.
/// Nunca ligada a rota de cliente (valor_contrato e interno).
/// </summary>
public sealed class PrestadorRepository : IPrestadorRepository
{
    private const string Colunas = @"
        id AS Id, obra_id AS ObraId, nome AS Nome, funcao AS Funcao, valor_contrato AS ValorContrato,
        created_at AS CreatedAt, updated_at AS UpdatedAt";

    private readonly IDbConnectionFactory _connectionFactory;

    public PrestadorRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<Prestador> CreateAsync(Prestador prestador, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO prestadores (id, obra_id, nome, funcao, valor_contrato, created_at, updated_at)
            VALUES (@Id, @ObraId, @Nome, @Funcao, @ValorContrato, @CreatedAt, @UpdatedAt)";

        await connection.ExecuteAsync(new CommandDefinition(sql, prestador, cancellationToken: ct));
        return prestador;
    }

    public async Task<Prestador?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT " + Colunas + " FROM prestadores WHERE id = @Id AND obra_id = @ObraId";

        return await connection.QuerySingleOrDefaultAsync<Prestador>(
            new CommandDefinition(sql, new { Id = id, ObraId = obraId }, cancellationToken: ct));
    }

    public async Task<IReadOnlyList<Prestador>> GetByObraIdAsync(Guid obraId, string? busca, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Filtro de obra e de busca no SQL, parametrizados. ESCAPE '\' faz % e _ digitados valerem como texto literal.
        const string sql = @"
            SELECT " + Colunas + @"
            FROM prestadores
            WHERE obra_id = @ObraId
              AND (@Busca::text IS NULL
                   OR nome ILIKE @Busca ESCAPE '\'
                   OR funcao ILIKE @Busca ESCAPE '\')
            ORDER BY nome ASC, id ASC";

        var rows = await connection.QueryAsync<Prestador>(
            new CommandDefinition(sql, new { ObraId = obraId, Busca = PadraoBusca(busca) }, cancellationToken: ct));
        return rows.ToList();
    }

    public async Task<Prestador?> UpdateAsync(Prestador prestador, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            UPDATE prestadores
            SET nome = @Nome, funcao = @Funcao, valor_contrato = @ValorContrato, updated_at = @UpdatedAt
            WHERE id = @Id AND obra_id = @ObraId
            RETURNING " + Colunas;

        return await connection.QuerySingleOrDefaultAsync<Prestador>(new CommandDefinition(sql, new
        {
            prestador.Id,
            prestador.ObraId,
            prestador.Nome,
            prestador.Funcao,
            prestador.ValorContrato,
            prestador.UpdatedAt
        }, cancellationToken: ct));
    }

    public async Task<bool> DeleteAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Nenhuma tabela referencia prestadores (schemas 001..010): exclusao definitiva.
        const string sql = "DELETE FROM prestadores WHERE id = @Id AND obra_id = @ObraId";

        var afetadas = await connection.ExecuteAsync(
            new CommandDefinition(sql, new { Id = id, ObraId = obraId }, cancellationToken: ct));
        return afetadas > 0;
    }

    private static string? PadraoBusca(string? busca) =>
        string.IsNullOrEmpty(busca)
            ? null
            : "%" + busca.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_") + "%";
}
