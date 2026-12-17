using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

public sealed class LogAuditoriaRepository : ILogAuditoriaRepository
{
    // Todos os filtros no SQL, combinados com E. Cada parametro nulo desliga o seu filtro (casts explicitos para o Postgres
    // tipar o parametro nulo). ESCAPE '\' faz %, _ e \ digitados valerem como texto literal.
    // De/AteExclusivo sao instantes UTC (timestamptz): "ate" inclusivo chega aqui como o dia seguinte 00:00 UTC.
    // O JOIN em users e LEFT (usuario nulo/removido = sem nome) e a busca tambem olha nome e e-mail de quem agiu.
    private const string FromWhere = @"
            FROM log_auditoria l
            LEFT JOIN users u ON u.id = l.user_id
            WHERE (@Acao::text IS NULL OR l.acao = @Acao::text)
              AND (@Entidade::text IS NULL OR l.entidade = @Entidade::text)
              AND (@UserId::uuid IS NULL OR l.user_id = @UserId::uuid)
              AND (@De::timestamptz IS NULL OR l.created_at >= @De::timestamptz)
              AND (@AteExclusivo::timestamptz IS NULL OR l.created_at < @AteExclusivo::timestamptz)
              AND (@Busca::text IS NULL
                   OR l.acao ILIKE @Busca::text ESCAPE '\'
                   OR l.entidade ILIKE @Busca::text ESCAPE '\'
                   OR u.name ILIKE @Busca::text ESCAPE '\'
                   OR u.email ILIKE @Busca::text ESCAPE '\')";

    private readonly IDbConnectionFactory _connectionFactory;

    public LogAuditoriaRepository(IDbConnectionFactory connectionFactory) => _connectionFactory = connectionFactory;

    public async Task<LogAuditoria> CreateAsync(LogAuditoria log)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            INSERT INTO log_auditoria (id, user_id, acao, entidade, entidade_id, detalhes, created_at)
            VALUES (@Id, @UserId, @Acao, @Entidade, @EntidadeId, @Detalhes::jsonb, @CreatedAt)";

        await connection.ExecuteAsync(sql, log);
        return log;
    }

    public async Task<IReadOnlyList<LogAuditoria>> GetByEntidadeAsync(string entidade, Guid entidadeId)
    {
        using var connection = _connectionFactory.CreateConnection();

        const string sql = @"
            SELECT id, user_id AS UserId, acao, entidade, entidade_id AS EntidadeId,
                   detalhes::text AS Detalhes, created_at AS CreatedAt
            FROM log_auditoria
            WHERE entidade = @Entidade AND entidade_id = @EntidadeId
            ORDER BY created_at DESC, id DESC";

        var rows = await connection.QueryAsync<LogAuditoria>(sql, new { Entidade = entidade, EntidadeId = entidadeId });
        return rows.ToList();
    }

    public async Task<(IReadOnlyList<LogAuditoriaItem> Items, int TotalItems)> GetPagedAsync(
        LogAuditoriaFiltro filtro, int pageIndex, int pageSize, CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        var parametros = new
        {
            filtro.Acao,
            filtro.Entidade,
            filtro.UserId,
            De = filtro.De,
            filtro.AteExclusivo,
            Busca = PadraoBusca(filtro.Busca),
            Offset = (long)pageIndex * pageSize,
            PageSize = pageSize
        };

        const string countSql = "SELECT COUNT(*) " + FromWhere;
        var totalItems = await connection.ExecuteScalarAsync<int>(new CommandDefinition(countSql, parametros, cancellationToken: ct));

        // Somente nome e e-mail do usuario (nunca password_hash nem outras colunas).
        const string pagedSql = @"
            SELECT l.id, l.user_id AS UserId, u.name AS UsuarioNome, u.email AS UsuarioEmail,
                   l.acao AS Acao, l.entidade AS Entidade, l.entidade_id AS EntidadeId,
                   l.detalhes::text AS Detalhes, l.created_at AS CreatedAt " + FromWhere + @"
            ORDER BY l.created_at DESC, l.id DESC
            OFFSET @Offset LIMIT @PageSize";

        var rows = await connection.QueryAsync<LogAuditoriaItem>(new CommandDefinition(pagedSql, parametros, cancellationToken: ct));
        return (rows.ToList(), totalItems);
    }

    public async Task<LogAuditoriaOpcoes> GetOpcoesAsync(CancellationToken ct = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        var acoes = await connection.QueryAsync<string>(new CommandDefinition(
            "SELECT DISTINCT acao FROM log_auditoria ORDER BY acao LIMIT @Limite",
            new { Limite = ILogAuditoriaRepository.MaxOpcoesAcoes }, cancellationToken: ct));

        var entidades = await connection.QueryAsync<string>(new CommandDefinition(
            "SELECT DISTINCT entidade FROM log_auditoria ORDER BY entidade LIMIT @Limite",
            new { Limite = ILogAuditoriaRepository.MaxOpcoesEntidades }, cancellationToken: ct));

        return new LogAuditoriaOpcoes(acoes.ToList(), entidades.ToList());
    }

    /// <summary>
    /// Padrao do ILIKE: o texto vira literal (<c>\</c>, <c>%</c> e <c>_</c> escapados com <c>\</c>) entre <c>%</c>. Null/vazio = sem filtro.
    /// Publico para teste direto.
    /// </summary>
    public static string? PadraoBusca(string? busca) =>
        string.IsNullOrEmpty(busca)
            ? null
            : "%" + busca.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_") + "%";
}
