using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Guarda em memoria os registros de auditoria gravados pela API (sem banco). Espelha a semantica do repositorio real
/// na listagem geral: filtros combinados com E, <c>AteExclusivo</c> exclusivo, busca literal sem caixa em acao/entidade/nome/e-mail
/// (o SQL real, com ILIKE e ESCAPE, nao e exercitado aqui), ordem <c>created_at DESC, id DESC</c> e LEFT JOIN de usuarios.
/// Conta as consultas de leitura para provar que um acesso negado nem chega ao repositorio.
/// </summary>
public sealed class FakeLogAuditoriaRepository : ILogAuditoriaRepository
{
    private readonly List<LogAuditoria> _logs = [];
    private readonly Dictionary<Guid, (string Nome, string Email)> _usuarios = new();

    public IReadOnlyList<LogAuditoria> Logs => _logs;

    /// <summary>Quantas consultas de leitura (por entidade, lista e opcoes) chegaram ao repositorio.</summary>
    public int Leituras { get; private set; }

    /// <summary>Ultimo filtro, pagina e tamanho recebidos pela listagem geral.</summary>
    public LogAuditoriaFiltro? UltimoFiltro { get; private set; }
    public int UltimoPageIndex { get; private set; }
    public int UltimoPageSize { get; private set; }

    /// <summary>Usuario que existe no banco (entra no LEFT JOIN). Quem nao for semeado aparece como removido (nome e e-mail nulos).</summary>
    public void SemearUsuario(Guid id, string nome, string email) => _usuarios[id] = (nome, email);

    public Task<LogAuditoria> CreateAsync(LogAuditoria log)
    {
        _logs.Add(log);
        return Task.FromResult(log);
    }

    public Task<IReadOnlyList<LogAuditoria>> GetByEntidadeAsync(string entidade, Guid entidadeId)
    {
        Leituras++;

        var logs = _logs
            .Where(l => l.Entidade == entidade && l.EntidadeId == entidadeId)
            .OrderByDescending(l => l.CreatedAt)
            .ThenByDescending(l => l.Id)
            .ToList()
            .AsReadOnly();

        return Task.FromResult<IReadOnlyList<LogAuditoria>>(logs);
    }

    public Task<(IReadOnlyList<LogAuditoriaItem> Items, int TotalItems)> GetPagedAsync(
        LogAuditoriaFiltro filtro, int pageIndex, int pageSize, CancellationToken ct = default)
    {
        Leituras++;
        UltimoFiltro = filtro;
        UltimoPageIndex = pageIndex;
        UltimoPageSize = pageSize;

        var filtrados = _logs
            .Select(ToItem)
            .Where(i => filtro.Acao is null || i.Acao == filtro.Acao)
            .Where(i => filtro.Entidade is null || i.Entidade == filtro.Entidade)
            .Where(i => filtro.UserId is null || i.UserId == filtro.UserId)
            .Where(i => filtro.De is null || i.CreatedAt >= filtro.De)
            .Where(i => filtro.AteExclusivo is null || i.CreatedAt < filtro.AteExclusivo)
            .Where(i => filtro.Busca is null || Casa(i, filtro.Busca))
            .OrderByDescending(i => i.CreatedAt)
            .ThenByDescending(i => i.Id)
            .ToList();

        var pagina = filtrados.Skip(pageIndex * pageSize).Take(pageSize).ToList();
        return Task.FromResult<(IReadOnlyList<LogAuditoriaItem>, int)>((pagina, filtrados.Count));
    }

    public Task<LogAuditoriaOpcoes> GetOpcoesAsync(CancellationToken ct = default)
    {
        Leituras++;

        var acoes = _logs.Select(l => l.Acao).Distinct().Order(StringComparer.Ordinal)
            .Take(ILogAuditoriaRepository.MaxOpcoesAcoes).ToList();
        var entidades = _logs.Select(l => l.Entidade).Distinct().Order(StringComparer.Ordinal)
            .Take(ILogAuditoriaRepository.MaxOpcoesEntidades).ToList();

        return Task.FromResult(new LogAuditoriaOpcoes(acoes, entidades));
    }

    private LogAuditoriaItem ToItem(LogAuditoria l)
    {
        string? nome = null;
        string? email = null;
        if (l.UserId is { } userId && _usuarios.TryGetValue(userId, out var usuario))
        {
            nome = usuario.Nome;
            email = usuario.Email;
        }

        return new LogAuditoriaItem
        {
            Id = l.Id,
            UserId = l.UserId,
            UsuarioNome = nome,
            UsuarioEmail = email,
            Acao = l.Acao,
            Entidade = l.Entidade,
            EntidadeId = l.EntidadeId,
            Detalhes = l.Detalhes,
            CreatedAt = l.CreatedAt
        };
    }

    private static bool Casa(LogAuditoriaItem i, string busca) =>
        Contem(i.Acao, busca) || Contem(i.Entidade, busca) || Contem(i.UsuarioNome, busca) || Contem(i.UsuarioEmail, busca);

    private static bool Contem(string? texto, string busca) =>
        texto is not null && texto.Contains(busca, StringComparison.OrdinalIgnoreCase);
}
