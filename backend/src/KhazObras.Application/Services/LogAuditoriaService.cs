using System.Globalization;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Auditoria;
using KhazObras.Application.Dtos.Common;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

public sealed class LogAuditoriaService
{
    public const int PageSizeMaximo = 100;
    public const int MaxAcaoEntidade = 100;
    public const int MaxBusca = 150;

    private readonly ILogAuditoriaRepository _repository;

    public LogAuditoriaService(ILogAuditoriaRepository repository) => _repository = repository;

    public async Task RegistrarAsync(Guid? userId, string acao, string entidade, Guid? entidadeId, string? detalhes = null)
    {
        await _repository.CreateAsync(new LogAuditoria
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Acao = acao,
            Entidade = entidade,
            EntidadeId = entidadeId,
            Detalhes = detalhes,
            CreatedAt = DateTime.UtcNow
        });
    }

    /// <summary>
    /// Registros de uma entidade (mais novo primeiro). <c>Detalhes</c> continua TEXTO (contrato anterior), ja mascarado:
    /// chaves sensiveis viram <c>"***"</c> e JSON ilegivel vira null. Vale tambem para o historico do relatorio mensal.
    /// </summary>
    public async Task<IReadOnlyList<LogAuditoriaResponse>> GetByEntidadeAsync(string entidade, Guid entidadeId)
    {
        var logs = await _repository.GetByEntidadeAsync(entidade, entidadeId);
        return logs
            .Select(l => new LogAuditoriaResponse(
                l.Id, l.UserId, l.Acao, l.Entidade, l.EntidadeId, AuditoriaDetalhesMascara.MascararTexto(l.Detalhes), l.CreatedAt))
            .ToList();
    }

    /// <summary>Listagem geral paginada (somente Master); o filtro ja chegou validado por <see cref="TryParseConsulta"/>.</summary>
    public async Task<PagedResult<LogAuditoriaListItemResponse>> GetPagedAsync(
        LogAuditoriaFiltro filtro, int pageIndex, int pageSize, CancellationToken ct = default)
    {
        var (items, totalItems) = await _repository.GetPagedAsync(filtro, pageIndex, pageSize, ct);
        var responses = items
            .Select(l => new LogAuditoriaListItemResponse(
                l.Id, l.UserId, l.UsuarioNome, l.UsuarioEmail, l.Acao, l.Entidade, l.EntidadeId,
                AuditoriaDetalhesMascara.Mascarar(l.Detalhes), l.CreatedAt))
            .ToList();

        return new PagedResult<LogAuditoriaListItemResponse>(totalItems, pageIndex, pageSize, responses);
    }

    public async Task<LogAuditoriaOpcoesResponse> GetOpcoesAsync(CancellationToken ct = default)
    {
        var opcoes = await _repository.GetOpcoesAsync(ct);
        return new LogAuditoriaOpcoesResponse(opcoes.Acoes, opcoes.Entidades);
    }

    /// <summary>Erro (400) do segmento <c>entidade</c> da rota por entidade: ate 100 caracteres, sem controle. Null = valido.</summary>
    public static string? ValidarEntidade(string? entidade)
    {
        if (string.IsNullOrWhiteSpace(entidade) || entidade.Length > MaxAcaoEntidade)
        {
            return $"A entidade deve ter de 1 a {MaxAcaoEntidade} caracteres.";
        }

        return entidade.Any(char.IsControl) ? "A entidade contem caracteres invalidos." : null;
    }

    /// <summary>
    /// Interpreta a query string da listagem geral. Devolve false com os erros por campo (formato
    /// <c>{ errors: { campo: [...] } }</c>; paginacao invalida em <c>paginacao</c>). Texto vazio = filtro ausente.
    /// <c>de</c>/<c>ate</c> (<c>yyyy-MM-dd</c>) sao inclusivos e em UTC; <c>ate</c> nao pode ser anterior a <c>de</c>.
    /// </summary>
    public static bool TryParseConsulta(
        int pageIndex, int pageSize,
        string? acao, string? entidade, string? userId, string? de, string? ate, string? busca,
        out LogAuditoriaFiltro filtro, out Dictionary<string, string[]> erros)
    {
        erros = new Dictionary<string, string[]>();
        filtro = new LogAuditoriaFiltro();

        if (pageIndex < 0 || pageSize < 1 || pageSize > PageSizeMaximo)
        {
            erros["paginacao"] = [$"pageIndex deve ser >= 0 e pageSize deve estar entre 1 e {PageSizeMaximo}."];
        }

        var acaoLimpa = LimparTextoExato(acao, "acao", MaxAcaoEntidade, erros);
        var entidadeLimpa = LimparTextoExato(entidade, "entidade", MaxAcaoEntidade, erros);
        var buscaLimpa = LimparTextoExato(busca, "busca", MaxBusca, erros);

        Guid? usuario = null;
        if (!string.IsNullOrWhiteSpace(userId))
        {
            if (Guid.TryParse(userId.Trim(), out var parsed))
            {
                usuario = parsed;
            }
            else
            {
                erros["userId"] = ["userId deve ser um GUID valido."];
            }
        }

        var inicio = LerData(de, "de", erros);
        var fim = LerData(ate, "ate", erros);
        if (inicio is not null && fim is not null && fim < inicio)
        {
            erros["ate"] = ["ate nao pode ser anterior a de."];
        }

        if (erros.Count > 0)
        {
            return false;
        }

        filtro = new LogAuditoriaFiltro(
            acaoLimpa,
            entidadeLimpa,
            usuario,
            inicio?.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc),
            fim?.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc),
            buscaLimpa);
        return true;
    }

    // Aparado; vazio = ausente; mais longo que o limite ou com caractere de controle (um NUL derrubaria o Postgres) = erro.
    private static string? LimparTextoExato(string? valor, string campo, int max, Dictionary<string, string[]> erros)
    {
        var limpo = valor?.Trim();
        if (string.IsNullOrEmpty(limpo))
        {
            return null;
        }

        if (limpo.Length > max)
        {
            erros[campo] = [$"{campo} aceita no maximo {max} caracteres."];
            return null;
        }

        if (limpo.Any(char.IsControl))
        {
            erros[campo] = [$"{campo} contem caracteres invalidos."];
            return null;
        }

        return limpo;
    }

    // yyyy-MM-dd, ano entre 2000 e 2100 (evita estouro de DateOnly ao somar 1 dia e datas sem sentido).
    private static DateOnly? LerData(string? valor, string campo, Dictionary<string, string[]> erros)
    {
        if (string.IsNullOrWhiteSpace(valor))
        {
            return null;
        }

        if (!DateOnly.TryParseExact(valor.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var data)
            || data.Year is < 2000 or > 2100)
        {
            erros[campo] = [$"{campo} deve estar no formato yyyy-MM-dd (ano entre 2000 e 2100)."];
            return null;
        }

        return data;
    }
}
