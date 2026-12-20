namespace KhazObras.Application.Dtos.Rentabilidade;

/// <summary>
/// Rentabilidade da obra (SPEC secao 6, item 10): EXCLUSIVA do admin (<c>RequireAuthorization("AdminOrMaster")</c>); o cliente
/// nunca ve custo real nem margem (secao 5, regra 7). Tipo proprio, separado dos DTOs do cliente: nenhum DTO do cliente
/// pode referenciar este grafo. Dinheiro em R$ com 2 casas; percentuais 0..100 com 1 casa. Todo campo anulavel e null
/// quando falta dado (a lista <c>Avisos</c> diz o que e por que). FORMULAS PROVISORIAS (<c>FormulasProvisorias: true</c>).
/// </summary>
public sealed record RentabilidadeResponse(
    Guid ObraId,
    DateOnly Hoje,
    RentabilidadeReceitaResponse Receita,
    RentabilidadeCustoResponse Custo,
    RentabilidadeMargemResponse Margem,
    RentabilidadeProjecaoResponse Projecao,
    IReadOnlyList<RentabilidadeMesResponse> SerieMensal,
    bool Truncado,
    int LimiteMeses,
    IReadOnlyList<string> Avisos,
    bool FormulasProvisorias,
    string? RotuloFormulas);

/// <summary>
/// ValorMedido = medicoes approved + invoice_issued; ValorFaturado = so invoice_issued; ValorRecebido = soma dos pagamentos
/// dos contratos (null se nenhum pagamento registrado); SaldoAMedir = contratado - medido (pode ser negativo).
/// </summary>
public sealed record RentabilidadeReceitaResponse(
    decimal ValorContratado,
    decimal ValorMedido,
    decimal ValorFaturado,
    decimal? ValorRecebido,
    decimal SaldoAMedir);

/// <summary>CustoReal = soma dos lancamentos do financeiro (todos, liberados ou nao ao cliente).</summary>
public sealed record RentabilidadeCustoResponse(
    decimal CustoReal,
    IReadOnlyList<RentabilidadeCustoCategoriaResponse> CustoPorCategoria);

/// <summary>Categoria em PascalCase (MaoDeObra, Material, Equipamento). PercentualDoCusto null se custo = 0; PercentualDaReceita null se medido = 0.</summary>
public sealed record RentabilidadeCustoCategoriaResponse(
    string Categoria,
    decimal Valor,
    decimal? PercentualDoCusto,
    decimal? PercentualDaReceita);

/// <summary>
/// MargemReais = medido - custo real; MargemPercentual sobre o medido (null se medido = 0);
/// MargemDeCaixaReais = recebido - custo real (null se recebido for null).
/// </summary>
public sealed record RentabilidadeMargemResponse(
    decimal MargemReais,
    decimal? MargemPercentual,
    decimal? MargemDeCaixaReais);

/// <summary>
/// Projecao PROVISORIA: CustoEstimadoNoTermino = custo real / avanco real x 100 (null se avanco = 0);
/// MargemProjetadaReais = contratado - custo estimado; MargemProjetadaPercentual sobre o contratado (null se contratado = 0).
/// </summary>
public sealed record RentabilidadeProjecaoResponse(
    decimal AvancoReal,
    decimal? CustoEstimadoNoTermino,
    decimal? MargemProjetadaReais,
    decimal? MargemProjetadaPercentual);

/// <summary>Mes yyyy-MM-01. Receita medida entra no mes da competencia da medicao; custo no mes_competencia do lancamento.</summary>
public sealed record RentabilidadeMesResponse(
    DateOnly Mes,
    decimal ReceitaMedida,
    decimal CustoReal,
    decimal Margem,
    decimal ReceitaMedidaAcumulada,
    decimal CustoRealAcumulado,
    decimal MargemAcumulada);
