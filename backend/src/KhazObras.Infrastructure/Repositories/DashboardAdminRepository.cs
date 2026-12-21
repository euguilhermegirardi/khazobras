using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>
/// Dashboard ADMIN e comparativo: leem o custo real (financeiro_lancamentos, TODOS os lancamentos, liberados ou nao ao
/// cliente) e as medicoes aprovadas. So Admin/Master chegam aqui (AdminOrMaster no endpoint); nenhuma rota de cliente usa
/// este repositorio. Sem escrita. Meses por <c>date_trunc('month', coluna::timestamp)::date</c>: a coluna e DATE, entao o
/// <c>::timestamp</c> evita qualquer dependencia do fuso da sessao.
/// </summary>
public sealed class DashboardAdminRepository : IDashboardAdminRepository
{
    // 5 consultas agregadas numa unica ida ao banco (QueryMultiple), todas presas a obra (WHERE obra_id / id = @ObraId).
    private const string SqlObra = @"
        SELECT id, nome, cliente_nome AS ClienteNome, valor_contratado AS ValorContratado, data_inicio AS DataInicio,
               data_previsao_termino AS DataPrevisaoTermino, status::text AS Status
        FROM obras
        WHERE id = @ObraId;

        SELECT id, nome, ordem, percentual_peso AS PercentualPeso, percentual_concluido AS PercentualConcluido,
               status, data_inicio_prevista AS DataInicioPrevista, data_inicio_real AS DataInicioReal,
               data_fim_prevista AS DataFimPrevista, data_fim_real AS DataFimReal
        FROM etapas
        WHERE obra_id = @ObraId
        ORDER BY ordem ASC, data_inicio_prevista ASC NULLS LAST, id ASC;

        SELECT categoria::text AS Categoria, SUM(valor) AS Valor
        FROM financeiro_lancamentos
        WHERE obra_id = @ObraId
        GROUP BY categoria;

        SELECT date_trunc('month', mes_competencia::timestamp)::date AS Competencia, SUM(valor) AS Valor
        FROM financeiro_lancamentos
        WHERE obra_id = @ObraId
        GROUP BY 1
        ORDER BY 1 ASC;

        SELECT date_trunc('month', competencia::timestamp)::date AS Competencia, SUM(valor_total) AS Valor
        FROM medicoes
        WHERE obra_id = @ObraId
          AND status IN ('approved'::medicao_status, 'invoice_issued'::medicao_status)
        GROUP BY 1
        ORDER BY 1 ASC;";

    // Comparativo, bloco 1: as obras (filtro de status e busca no SQL; LIMIT = limite + 1 para detectar o truncamento).
    private const string SqlComparativoObras = @"
        SELECT id, nome, valor_contratado AS ValorContratado, data_inicio AS DataInicio,
               data_previsao_termino AS DataPrevisaoTermino, status::text AS Status
        FROM obras
        WHERE (@Status::text IS NULL OR status = @Status::obra_status)
          AND (@Busca::text IS NULL OR nome ILIKE @Busca ESCAPE '\')
        ORDER BY nome ASC, id ASC
        LIMIT @LimiteMaisUm;";

    // Comparativo, blocos 2 a 4: uma consulta agregada por bloco para TODAS as obras da pagina (sem N+1).
    private const string SqlComparativoBlocos = @"
        SELECT obra_id AS ObraId, id, nome, ordem, percentual_peso AS PercentualPeso,
               percentual_concluido AS PercentualConcluido, status,
               data_inicio_prevista AS DataInicioPrevista, data_fim_prevista AS DataFimPrevista
        FROM etapas
        WHERE obra_id = ANY(@ObraIds);

        SELECT obra_id AS ObraId, SUM(valor) AS Valor
        FROM financeiro_lancamentos
        WHERE obra_id = ANY(@ObraIds)
        GROUP BY obra_id;

        SELECT obra_id AS ObraId, SUM(valor_total) AS Valor
        FROM medicoes
        WHERE obra_id = ANY(@ObraIds)
          AND status IN ('approved'::medicao_status, 'invoice_issued'::medicao_status)
        GROUP BY obra_id;";

    private readonly IDbConnectionFactory _connectionFactory;

    public DashboardAdminRepository(IDbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    public async Task<DashboardAdminDados?> GetObraAsync(Guid obraId, CancellationToken cancellationToken = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        var command = new CommandDefinition(SqlObra, new { ObraId = obraId }, cancellationToken: cancellationToken);
        using var grid = await connection.QueryMultipleAsync(command);

        var obra = await grid.ReadSingleOrDefaultAsync<ObraRow>();
        if (obra is null)
        {
            return null;
        }

        var etapas = (await grid.ReadAsync<EtapaRow>()).Select(r => r.ToEntity()).ToList();
        var categorias = (await grid.ReadAsync<CategoriaRow>())
            .Select(r => new CustoCategoria { Categoria = ParseCategoria(r.Categoria), Valor = r.Valor })
            .ToList();
        var custos = (await grid.ReadAsync<MesRow>())
            .Select(r => new CustoMes { Competencia = DateOnly.FromDateTime(r.Competencia), Valor = r.Valor })
            .ToList();
        var medidos = (await grid.ReadAsync<MesRow>())
            .Select(r => new MedidoMes { Competencia = DateOnly.FromDateTime(r.Competencia), Valor = r.Valor })
            .ToList();

        return new DashboardAdminDados
        {
            Obra = obra.ToEntity(),
            Etapas = etapas,
            CustoPorCategoria = categorias,
            CustoPorMes = custos,
            MedidoPorMes = medidos
        };
    }

    public async Task<ComparativoDados> GetComparativoAsync(
        ObraStatus? status, string? busca, int limite, CancellationToken cancellationToken = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        var obrasCommand = new CommandDefinition(
            SqlComparativoObras,
            new
            {
                Status = status is { } s ? ToDbStatus(s) : null,
                Busca = PadraoBusca(busca),
                LimiteMaisUm = limite + 1
            },
            cancellationToken: cancellationToken);
        var linhas = (await connection.QueryAsync<ObraRow>(obrasCommand)).ToList();

        var truncado = linhas.Count > limite;
        var obras = linhas.Take(limite).ToList();
        if (obras.Count == 0)
        {
            return new ComparativoDados { Obras = [], Truncado = false };
        }

        var blocosCommand = new CommandDefinition(
            SqlComparativoBlocos,
            new { ObraIds = obras.Select(o => o.Id).ToArray() },
            cancellationToken: cancellationToken);
        using var grid = await connection.QueryMultipleAsync(blocosCommand);

        var etapasPorObra = (await grid.ReadAsync<EtapaDaObraRow>())
            .GroupBy(r => r.ObraId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<Etapa>)g.Select(r => r.ToEntity()).ToList());
        var custoPorObra = (await grid.ReadAsync<TotalObraRow>()).ToDictionary(r => r.ObraId, r => r.Valor);
        var medidoPorObra = (await grid.ReadAsync<TotalObraRow>()).ToDictionary(r => r.ObraId, r => r.Valor);

        var resultado = obras
            .Select(o => new ComparativoObraDados
            {
                Obra = o.ToEntity(),
                Etapas = etapasPorObra.GetValueOrDefault(o.Id) ?? Array.Empty<Etapa>(),
                CustoReal = custoPorObra.GetValueOrDefault(o.Id),
                ValorMedido = medidoPorObra.GetValueOrDefault(o.Id)
            })
            .ToList();

        return new ComparativoDados { Obras = resultado, Truncado = truncado };
    }

    /// <summary>Padrao do ILIKE: texto literal (\, % e _ escapados com \) entre %. Null/vazio = sem filtro.</summary>
    public static string? PadraoBusca(string? busca) =>
        string.IsNullOrEmpty(busca)
            ? null
            : "%" + busca.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_") + "%";

    private static string ToDbStatus(ObraStatus status) => status switch
    {
        ObraStatus.EmAndamento => "em_andamento",
        ObraStatus.Concluida => "concluida",
        ObraStatus.Pausada => "pausada",
        _ => throw new ArgumentOutOfRangeException(nameof(status))
    };

    private static ItemTipo ParseCategoria(string categoria) => categoria switch
    {
        "mao_de_obra" => ItemTipo.MaoDeObra,
        "material" => ItemTipo.Material,
        "equipamento" => ItemTipo.Equipamento,
        _ => throw new InvalidOperationException($"Categoria desconhecida: {categoria}")
    };

    private static DateOnly? ToDateOnly(DateTime? value) =>
        value.HasValue ? DateOnly.FromDateTime(value.Value) : null;

    private sealed class ObraRow
    {
        public Guid Id { get; set; }
        public string Nome { get; set; } = string.Empty;
        public string? ClienteNome { get; set; }
        public decimal ValorContratado { get; set; }
        public DateTime? DataInicio { get; set; }
        public DateTime? DataPrevisaoTermino { get; set; }
        public string Status { get; set; } = string.Empty;

        public Obra ToEntity() => new()
        {
            Id = Id,
            Nome = Nome,
            ClienteNome = ClienteNome,
            ValorContratado = ValorContratado,
            DataInicio = ToDateOnly(DataInicio),
            DataPrevisaoTermino = ToDateOnly(DataPrevisaoTermino),
            Status = Status switch
            {
                "em_andamento" => ObraStatus.EmAndamento,
                "concluida" => ObraStatus.Concluida,
                "pausada" => ObraStatus.Pausada,
                _ => throw new InvalidOperationException($"Status desconhecido: {Status}")
            }
        };
    }

    private class EtapaRow
    {
        public Guid Id { get; set; }
        public string Nome { get; set; } = string.Empty;
        public int Ordem { get; set; }
        public decimal PercentualPeso { get; set; }
        public decimal PercentualConcluido { get; set; }
        public string Status { get; set; } = string.Empty;
        public DateTime? DataInicioPrevista { get; set; }
        public DateTime? DataInicioReal { get; set; }
        public DateTime? DataFimPrevista { get; set; }
        public DateTime? DataFimReal { get; set; }

        public Etapa ToEntity() => new()
        {
            Id = Id,
            Nome = Nome,
            Ordem = Ordem,
            PercentualPeso = PercentualPeso,
            PercentualConcluido = PercentualConcluido,
            Status = Status,
            DataInicioPrevista = ToDateOnly(DataInicioPrevista),
            DataInicioReal = ToDateOnly(DataInicioReal),
            DataFimPrevista = ToDateOnly(DataFimPrevista),
            DataFimReal = ToDateOnly(DataFimReal)
        };
    }

    private sealed class EtapaDaObraRow : EtapaRow
    {
        public Guid ObraId { get; set; }
    }

    private sealed class CategoriaRow
    {
        public string Categoria { get; set; } = string.Empty;
        public decimal Valor { get; set; }
    }

    private sealed class MesRow
    {
        public DateTime Competencia { get; set; }
        public decimal Valor { get; set; }
    }

    private sealed class TotalObraRow
    {
        public Guid ObraId { get; set; }
        public decimal Valor { get; set; }
    }
}
