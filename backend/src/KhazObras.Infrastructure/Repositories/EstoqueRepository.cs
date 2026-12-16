using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;
using Npgsql;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>
/// Tabelas estoque_itens e estoque_movimentacoes (schema 006), por obra. Todo acesso a item filtra por <c>obra_id</c>
/// no SQL; a movimentacao nao tem obra_id, entao e sempre lida/gravada a partir do item da obra. Nunca ligada a rota de
/// cliente. O saldo so muda junto com a movimentacao, na mesma conexao e transacao.
/// </summary>
public sealed class EstoqueRepository : IEstoqueRepository
{
    private const string ColunasItem = @"
        id AS Id, obra_id AS ObraId, nome AS Nome, unidade AS Unidade, quantidade_atual AS QuantidadeAtual,
        created_at AS CreatedAt, updated_at AS UpdatedAt";

    /// <summary>SQLSTATE 22003: numeric_value_out_of_range (saldo acima de NUMERIC(12,2)).</summary>
    private const string NumericoForaDoIntervalo = "22003";

    private readonly IDbConnectionFactory _connectionFactory;

    public EstoqueRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<EstoqueItem> CreateItemAsync(EstoqueItem item, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO estoque_itens (id, obra_id, nome, unidade, quantidade_atual, created_at, updated_at)
            VALUES (@Id, @ObraId, @Nome, @Unidade, @QuantidadeAtual, @CreatedAt, @UpdatedAt)";

        await connection.ExecuteAsync(new CommandDefinition(sql, item, cancellationToken: ct));
        return item;
    }

    public async Task<EstoqueItem?> GetItemByIdAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = "SELECT " + ColunasItem + " FROM estoque_itens WHERE id = @Id AND obra_id = @ObraId";

        return await connection.QuerySingleOrDefaultAsync<EstoqueItem>(
            new CommandDefinition(sql, new { Id = id, ObraId = obraId }, cancellationToken: ct));
    }

    public async Task<IReadOnlyList<EstoqueItem>> GetItensByObraIdAsync(Guid obraId, string? busca, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Filtro de obra e de busca no SQL, parametrizados. ESCAPE '\' faz % e _ digitados valerem como texto literal.
        const string sql = @"
            SELECT " + ColunasItem + @"
            FROM estoque_itens
            WHERE obra_id = @ObraId
              AND (@Busca::text IS NULL
                   OR nome ILIKE @Busca ESCAPE '\'
                   OR unidade ILIKE @Busca ESCAPE '\')
            ORDER BY nome ASC, id ASC";

        var rows = await connection.QueryAsync<EstoqueItem>(
            new CommandDefinition(sql, new { ObraId = obraId, Busca = PadraoBusca(busca) }, cancellationToken: ct));
        return rows.ToList();
    }

    public async Task<EstoqueItem?> UpdateItemAsync(EstoqueItem item, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // Nao toca em quantidade_atual: o saldo so muda por movimentacao.
        const string sql = @"
            UPDATE estoque_itens
            SET nome = @Nome, unidade = @Unidade, updated_at = @UpdatedAt
            WHERE id = @Id AND obra_id = @ObraId
            RETURNING " + ColunasItem;

        return await connection.QuerySingleOrDefaultAsync<EstoqueItem>(new CommandDefinition(sql, new
        {
            item.Id,
            item.ObraId,
            item.Nome,
            item.Unidade,
            item.UpdatedAt
        }, cancellationToken: ct));
    }

    public async Task<RemocaoItemStatus> DeleteItemAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();
        using var transaction = connection.BeginTransaction();

        try
        {
            // Trava a linha do item: uma movimentacao concorrente espera, entao a contagem abaixo nao fica velha.
            const string travaSql = "SELECT id FROM estoque_itens WHERE id = @Id AND obra_id = @ObraId FOR UPDATE";
            var existe = await connection.QuerySingleOrDefaultAsync<Guid?>(
                new CommandDefinition(travaSql, new { Id = id, ObraId = obraId }, transaction, cancellationToken: ct));
            if (existe is null)
            {
                transaction.Rollback();
                return RemocaoItemStatus.NaoEncontrado;
            }

            // A FK e ON DELETE CASCADE: sem esta checagem o historico sumiria junto com o item.
            const string movSql = "SELECT EXISTS (SELECT 1 FROM estoque_movimentacoes WHERE item_id = @Id)";
            var temMovimentacoes = await connection.ExecuteScalarAsync<bool>(
                new CommandDefinition(movSql, new { Id = id }, transaction, cancellationToken: ct));
            if (temMovimentacoes)
            {
                transaction.Rollback();
                return RemocaoItemStatus.TemMovimentacoes;
            }

            const string deleteSql = "DELETE FROM estoque_itens WHERE id = @Id AND obra_id = @ObraId";
            await connection.ExecuteAsync(
                new CommandDefinition(deleteSql, new { Id = id, ObraId = obraId }, transaction, cancellationToken: ct));

            transaction.Commit();
            return RemocaoItemStatus.Removido;
        }
        catch
        {
            transaction.Rollback();
            throw;
        }
    }

    public async Task<IReadOnlyList<EstoqueMovimentacao>> GetMovimentacoesAsync(Guid obraId, Guid itemId, int limite, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        // A movimentacao nao tem obra_id: junta com o item e filtra pela obra.
        const string sql = @"
            SELECT m.id AS Id, m.item_id AS ItemId, m.tipo::text AS Tipo, m.quantidade AS Quantidade,
                   m.data AS Data, m.created_at AS CreatedAt
            FROM estoque_movimentacoes m
            JOIN estoque_itens i ON i.id = m.item_id
            WHERE m.item_id = @ItemId AND i.obra_id = @ObraId
            ORDER BY m.data DESC, m.created_at DESC, m.id DESC
            LIMIT @Limite";

        var rows = await connection.QueryAsync<MovimentacaoRow>(
            new CommandDefinition(sql, new { ItemId = itemId, ObraId = obraId, Limite = limite }, cancellationToken: ct));
        return rows.Select(r => r.ToEntity()).ToList();
    }

    public async Task<RegistroMovimentacaoResultado> RegistrarMovimentacaoAsync(Guid obraId, EstoqueMovimentacao movimentacao, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();
        using var transaction = connection.BeginTransaction();

        try
        {
            var delta = movimentacao.Tipo == "entrada" ? movimentacao.Quantidade : -movimentacao.Quantidade;

            // Atualizacao atomica: o UPDATE trava a linha, e a guarda "saldo + delta >= 0" e reavaliada depois da espera,
            // entao duas saidas simultaneas nunca estouram o saldo. Sem linha devolvida = item ausente ou saldo curto.
            const string saldoSql = @"
                UPDATE estoque_itens
                SET quantidade_atual = quantidade_atual + @Delta, updated_at = @Agora
                WHERE id = @ItemId AND obra_id = @ObraId AND quantidade_atual + @Delta >= 0
                RETURNING quantidade_atual";

            decimal? saldo;
            try
            {
                saldo = await connection.QuerySingleOrDefaultAsync<decimal?>(new CommandDefinition(
                    saldoSql,
                    new { Delta = delta, Agora = DateTime.UtcNow, ItemId = movimentacao.ItemId, ObraId = obraId },
                    transaction,
                    cancellationToken: ct));
            }
            catch (PostgresException ex) when (ex.SqlState == NumericoForaDoIntervalo)
            {
                transaction.Rollback();
                return new RegistroMovimentacaoResultado(RegistroMovimentacaoStatus.SaldoExcedeLimite);
            }

            if (saldo is null)
            {
                const string existeSql = "SELECT id FROM estoque_itens WHERE id = @ItemId AND obra_id = @ObraId";
                var existe = await connection.QuerySingleOrDefaultAsync<Guid?>(new CommandDefinition(
                    existeSql, new { movimentacao.ItemId, ObraId = obraId }, transaction, cancellationToken: ct));

                transaction.Rollback();
                return new RegistroMovimentacaoResultado(existe is null
                    ? RegistroMovimentacaoStatus.ItemNaoEncontrado
                    : RegistroMovimentacaoStatus.SaldoInsuficiente);
            }

            const string insertSql = @"
                INSERT INTO estoque_movimentacoes (id, item_id, tipo, quantidade, data, created_at)
                VALUES (@Id, @ItemId, @Tipo::estoque_movimentacao_tipo, @Quantidade, @Data, @CreatedAt)";

            await connection.ExecuteAsync(new CommandDefinition(insertSql, new
            {
                movimentacao.Id,
                movimentacao.ItemId,
                movimentacao.Tipo,
                movimentacao.Quantidade,
                Data = movimentacao.Data.ToDateTime(TimeOnly.MinValue),
                movimentacao.CreatedAt
            }, transaction, cancellationToken: ct));

            transaction.Commit();
            return new RegistroMovimentacaoResultado(RegistroMovimentacaoStatus.Ok, saldo.Value);
        }
        catch
        {
            transaction.Rollback();
            throw;
        }
    }

    private static string? PadraoBusca(string? busca) =>
        string.IsNullOrEmpty(busca)
            ? null
            : "%" + busca.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_") + "%";

    private sealed class MovimentacaoRow
    {
        public Guid Id { get; set; }
        public Guid ItemId { get; set; }
        public string Tipo { get; set; } = string.Empty;
        public decimal Quantidade { get; set; }
        public DateTime Data { get; set; }
        public DateTime CreatedAt { get; set; }

        public EstoqueMovimentacao ToEntity() => new()
        {
            Id = Id,
            ItemId = ItemId,
            Tipo = Tipo,
            Quantidade = Quantidade,
            Data = DateOnly.FromDateTime(Data),
            CreatedAt = CreatedAt
        };
    }
}
