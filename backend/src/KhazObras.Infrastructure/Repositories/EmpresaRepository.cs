using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>Tabela empresa (schema 009): uma unica linha, id = 1 (CHECK no banco).</summary>
public sealed class EmpresaRepository : IEmpresaRepository
{
    private const string Colunas = @"
        nome AS Nome, cnpj_cpf AS CnpjCpf, engenheiro_responsavel AS EngenheiroResponsavel,
        crea AS Crea, telefone AS Telefone, email AS Email, endereco AS Endereco,
        updated_at AS UpdatedAt, updated_by AS UpdatedBy";

    private readonly IDbConnectionFactory _connectionFactory;

    public EmpresaRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<Empresa?> GetAsync(CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT " + Colunas + " FROM empresa WHERE id = 1";

        return await connection.QuerySingleOrDefaultAsync<Empresa>(new CommandDefinition(sql, cancellationToken: ct));
    }

    public async Task<Empresa> UpsertAsync(Empresa empresa, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Um unico comando atomico: cria na primeira escrita e atualiza nas seguintes (sem corrida SELECT-depois-INSERT).
        // Concatenacao de constantes em tempo de compilacao (lista de colunas); os valores vao por parametro.
        const string sql = @"
            INSERT INTO empresa (id, nome, cnpj_cpf, engenheiro_responsavel, crea, telefone, email, endereco, updated_at, updated_by)
            VALUES (1, @Nome, @CnpjCpf, @EngenheiroResponsavel, @Crea, @Telefone, @Email, @Endereco, @UpdatedAt, @UpdatedBy)
            ON CONFLICT (id) DO UPDATE SET
                nome = EXCLUDED.nome,
                cnpj_cpf = EXCLUDED.cnpj_cpf,
                engenheiro_responsavel = EXCLUDED.engenheiro_responsavel,
                crea = EXCLUDED.crea,
                telefone = EXCLUDED.telefone,
                email = EXCLUDED.email,
                endereco = EXCLUDED.endereco,
                updated_at = EXCLUDED.updated_at,
                updated_by = EXCLUDED.updated_by
            RETURNING " + Colunas;

        return await connection.QuerySingleAsync<Empresa>(new CommandDefinition(sql, empresa, cancellationToken: ct));
    }
}
