using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>Tabela fornecedores (schemas 006 e 010). Cadastro global: sem escopo de obra, nunca ligado a rota de cliente.</summary>
public sealed class FornecedorRepository : IFornecedorRepository
{
    private const string Colunas = @"
        id AS Id, nome AS Nome, cnpj_cpf AS CnpjCpf, contato AS Contato, categoria AS Categoria,
        ativo AS Ativo, created_at AS CreatedAt, updated_at AS UpdatedAt";

    private readonly IDbConnectionFactory _connectionFactory;

    public FornecedorRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<Fornecedor> CreateAsync(Fornecedor fornecedor, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO fornecedores (id, nome, cnpj_cpf, contato, categoria, ativo, created_at, updated_at)
            VALUES (@Id, @Nome, @CnpjCpf, @Contato, @Categoria, @Ativo, @CreatedAt, @UpdatedAt)";

        await connection.ExecuteAsync(new CommandDefinition(sql, fornecedor, cancellationToken: ct));
        return fornecedor;
    }

    public async Task<Fornecedor?> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT " + Colunas + " FROM fornecedores WHERE id = @Id";

        return await connection.QuerySingleOrDefaultAsync<Fornecedor>(
            new CommandDefinition(sql, new { Id = id }, cancellationToken: ct));
    }

    public async Task<IReadOnlyList<Fornecedor>> GetAllAsync(FornecedorFiltro filtro, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Todos os filtros no SQL, parametrizados. ESCAPE '\' faz % e _ digitados valerem como texto literal.
        // BuscaDigitos permite achar "12345678000195" num documento guardado como "12.345.678/0001-95".
        const string sql = @"
            SELECT " + Colunas + @"
            FROM fornecedores
            WHERE (@Busca::text IS NULL
                   OR nome ILIKE @Busca ESCAPE '\'
                   OR contato ILIKE @Busca ESCAPE '\'
                   OR cnpj_cpf ILIKE @Busca ESCAPE '\'
                   OR (@BuscaDigitos::text IS NOT NULL
                       AND regexp_replace(cnpj_cpf, '[^0-9]', '', 'g') LIKE @BuscaDigitos))
              AND (@Ativo::boolean IS NULL OR ativo = @Ativo)
              AND (@Categoria::text IS NULL OR lower(categoria) = lower(@Categoria))
            ORDER BY nome ASC, id ASC";

        var rows = await connection.QueryAsync<Fornecedor>(new CommandDefinition(sql, new
        {
            Busca = PadraoBusca(filtro.Busca),
            BuscaDigitos = PadraoBuscaDigitos(filtro.Busca),
            filtro.Ativo,
            filtro.Categoria
        }, cancellationToken: ct));

        return rows.ToList();
    }

    public async Task<bool> ExisteDocumentoAsync(string digitos, Guid? ignorarId, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Mesma expressao do indice idx_fornecedores_cnpj_cpf_digitos (script 010).
        const string sql = @"
            SELECT EXISTS (
                SELECT 1 FROM fornecedores
                WHERE cnpj_cpf IS NOT NULL
                  AND regexp_replace(cnpj_cpf, '[^0-9]', '', 'g') = @Digitos
                  AND (@IgnorarId::uuid IS NULL OR id <> @IgnorarId))";

        return await connection.ExecuteScalarAsync<bool>(
            new CommandDefinition(sql, new { Digitos = digitos, IgnorarId = ignorarId }, cancellationToken: ct));
    }

    public async Task<Fornecedor?> UpdateAsync(Fornecedor fornecedor, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            UPDATE fornecedores
            SET nome = @Nome, cnpj_cpf = @CnpjCpf, contato = @Contato, categoria = @Categoria,
                ativo = @Ativo, updated_at = @UpdatedAt
            WHERE id = @Id
            RETURNING " + Colunas;

        return await connection.QuerySingleOrDefaultAsync<Fornecedor>(new CommandDefinition(sql, new
        {
            fornecedor.Id,
            fornecedor.Nome,
            fornecedor.CnpjCpf,
            fornecedor.Contato,
            fornecedor.Categoria,
            fornecedor.Ativo,
            fornecedor.UpdatedAt
        }, cancellationToken: ct));
    }

    public async Task<bool> DeleteAsync(Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Nenhuma tabela referencia fornecedores (schemas 001..010): exclusao definitiva.
        const string sql = "DELETE FROM fornecedores WHERE id = @Id";

        var afetadas = await connection.ExecuteAsync(new CommandDefinition(sql, new { Id = id }, cancellationToken: ct));
        return afetadas > 0;
    }

    private static string? PadraoBusca(string? busca) =>
        string.IsNullOrEmpty(busca)
            ? null
            : "%" + busca.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_") + "%";

    private static string? PadraoBuscaDigitos(string? busca)
    {
        if (string.IsNullOrEmpty(busca))
        {
            return null;
        }

        var digitos = new string(busca.Where(char.IsAsciiDigit).ToArray());
        return digitos.Length == 0 ? null : "%" + digitos + "%";
    }
}
