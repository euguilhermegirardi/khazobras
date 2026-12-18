namespace KhazObras.Application.Dtos.Dashboard;

/// <summary>
/// Dashboard ADMIN da obra (SPEC secao 6, item 2). CONTEM CUSTO REAL, MARGEM, SPI e CPI: so Admin/Master
/// (<c>RequireAuthorization("AdminOrMaster")</c>). Nenhuma rota de cliente pode devolver este tipo nem os filhos dele;
/// o cliente tem o DTO proprio <see cref="DashboardClienteResponse"/>.
/// Arredondamento so na borda: percentuais 1 casa, SPI/CPI 2 casas, dinheiro 2 casas (afastando de zero).
/// </summary>
public sealed record DashboardAdminResponse(
    DashboardObraResponse Obra,
    DashboardAdminValoresResponse Valores,
    DashboardAdminIndicadoresResponse Indicadores,
    DashboardAdminPrazoResponse Prazo,
    IReadOnlyList<DashboardCustoCategoriaResponse> CustoPorCategoria,
    IReadOnlyList<DashboardSerieMensalResponse> SerieMensal,
    IReadOnlyList<DashboardAdminEtapaResponse> Etapas,
    bool FormulasProvisorias,
    string? RotuloFormulas,
    IReadOnlyList<string> Avisos,
    DateTimeOffset GeradoEm);

/// <summary>
/// ValorMedido = medicoes approved + invoice_issued. ValorAMedir = contratado - medido (pode ser negativo).
/// CustoReal = soma dos lancamentos do financeiro. ValorAgregado = EV. MargemReais = medido - custo real (pode ser negativa).
/// MargemPercentual = margem / medido x 100 (null se medido = 0).
/// </summary>
public sealed record DashboardAdminValoresResponse(
    decimal ValorContratado,
    decimal ValorMedido,
    decimal ValorAMedir,
    decimal CustoReal,
    decimal ValorAgregado,
    decimal MargemReais,
    decimal? MargemPercentual);

/// <summary>
/// AvancoReal/AvancoPlanejado em 0..100. Spi = real/planejado (null se planejado = 0); Cpi = EV/custo real (null se custo = 0).
/// EtapasSemDatas = etapas fora do avanco planejado por falta de data prevista (inicio ou fim).
/// </summary>
public sealed record DashboardAdminIndicadoresResponse(
    decimal AvancoReal,
    decimal AvancoPlanejado,
    decimal? Spi,
    decimal? Cpi,
    int EtapasSemDatas);

/// <summary>
/// DiasRestantes negativo = passou da previsao (null sem previsao). AtrasoDias = 0 se no prazo ou concluida.
/// DesvioProjetadoDias positivo = no ritmo atual termina depois da previsao (null se nao der para projetar).
/// </summary>
public sealed record DashboardAdminPrazoResponse(
    DateOnly? DataInicio,
    DateOnly? DataPrevisaoTermino,
    int? DiasRestantes,
    int AtrasoDias,
    int? DesvioProjetadoDias);

/// <summary>Categoria PascalCase (MaoDeObra, Material, Equipamento); as tres sempre presentes, com 0 se nao houver custo.</summary>
public sealed record DashboardCustoCategoriaResponse(string Categoria, decimal Valor);

/// <summary>Competencia = dia 1 do mes. Mes sem dado = 0 entre o primeiro e o ultimo mes. Acumulados correm desde o primeiro mes.</summary>
public sealed record DashboardSerieMensalResponse(
    DateOnly Competencia,
    decimal CustoReal,
    decimal ValorMedido,
    decimal CustoRealAcumulado,
    decimal ValorMedidoAcumulado);

/// <summary>
/// Previsto x real: datas previstas e % planejado hoje (null sem as duas datas) contra datas reais e % concluido.
/// Peso e interno (so admin). Atrasada = nao concluida e fim previsto anterior a hoje.
/// </summary>
public sealed record DashboardAdminEtapaResponse(
    Guid EtapaId,
    string Nome,
    int Ordem,
    decimal Peso,
    string Status,
    decimal PercentualConcluido,
    decimal? PercentualPlanejado,
    DateOnly? DataInicioPrevista,
    DateOnly? DataFimPrevista,
    DateOnly? DataInicioReal,
    DateOnly? DataFimReal,
    bool Atrasada);
