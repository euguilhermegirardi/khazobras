namespace KhazObras.Application.Dtos.Dashboard;

/// <summary>
/// Comparativo entre obras (SPEC secao 6, item 2). CONTEM CUSTO REAL E MARGEM: so Admin/Master. Nao e uma lista paginada:
/// ate <c>Limite</c> obras ordenadas por nome; <c>Truncado</c> = havia mais obras que o limite (refine por status/busca).
/// </summary>
public sealed record ComparativoResponse(
    IReadOnlyList<ComparativoObraResponse> Items,
    bool Truncado,
    int Limite,
    bool FormulasProvisorias,
    string? RotuloFormulas,
    DateTimeOffset GeradoEm);

/// <summary>Status PascalCase (EmAndamento, Concluida, Pausada). AvancoReal/AvancoPlanejado em 0..100. Spi/Cpi/Margem nulos quando indefinidos.</summary>
public sealed record ComparativoObraResponse(
    Guid ObraId,
    string Nome,
    string Status,
    decimal ValorContratado,
    decimal ValorMedido,
    decimal CustoReal,
    decimal? MargemPercentual,
    decimal AvancoReal,
    decimal AvancoPlanejado,
    decimal? Spi,
    decimal? Cpi,
    int? DiasRestantes);
