namespace KhazObras.Domain.Entities;

/// <summary>Item da equipe presente no dia: funcao (ex.: "Pedreiro") e quantidade de pessoas.</summary>
public sealed record RdoEquipeItem(string Funcao, int Quantidade);

/// <summary>
/// RDO, o diario de obra (tabela rdo, schema 012): um registro por obra e por dia. Os campos de dominio guardam o valor do
/// banco em snake_case: clima <c>sol|nublado|chuva|chuva_forte</c> e condicao de trabalho <c>normal|parcial|paralisado</c>.
/// Uso interno (Admin/Master); nunca e exposto ao cliente. Sem maquina de estados.
/// </summary>
public sealed class Rdo
{
    public const string ClimaSol = "sol";
    public const string ClimaNublado = "nublado";
    public const string ClimaChuva = "chuva";
    public const string ClimaChuvaForte = "chuva_forte";

    public const string CondicaoNormal = "normal";
    public const string CondicaoParcial = "parcial";
    public const string CondicaoParalisado = "paralisado";

    public Guid Id { get; set; }
    public Guid ObraId { get; set; }
    public DateOnly Data { get; set; }
    public string ClimaManha { get; set; } = ClimaSol;
    public string ClimaTarde { get; set; } = ClimaSol;
    public string CondicaoTrabalho { get; set; } = CondicaoNormal;
    public List<RdoEquipeItem> Equipe { get; set; } = [];
    public string ServicosExecutados { get; set; } = string.Empty;
    public string? Ocorrencias { get; set; }
    public string? Observacoes { get; set; }
    public Guid? CreatedByUserId { get; set; }

    /// <summary>Nome do autor, preenchido so nas leituras (LEFT JOIN users); nunca gravado.</summary>
    public string? CriadoPorNome { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
