namespace KhazObras.Application.Relatorios;

// Modelo IMUTAVEL do PDF consolidado final da obra (SPEC secao 7). Conjunto proprio de records, montado so com o que o CLIENTE
// ja poderia ver: valores previstos/contratados/medidos/faturados e o que foi recebido. Regra do dono: o PDF pode ser entregue ao
// cliente, entao NENHUM tipo daqui pode alcancar custo real, margem, rentabilidade, KPIs ou lancamento de custo interno. Um teste de
// reflexao (RelatorioConsolidadoModeloTests) percorre o grafo de tipos e falha se algum desses aparecer. Ao acrescentar um campo,
// use so tipos primitivos, DateOnly, decimal, string, byte[] e os records deste arquivo.
//
// Textos ja chegam limpos (TextoSeguro) e em portugues do Brasil; datas, moeda e percentuais sao formatados pelo adaptador
// (FormatoPtBr) a partir dos valores tipados.

public sealed record RelatorioConsolidadoModelo(
    CapaConsolidada Capa,
    ResumoConsolidado Resumo,
    IReadOnlyList<EtapaConsolidada> Etapas,
    IReadOnlyList<MedicaoConsolidada> Medicoes,
    IReadOnlyList<ContratoConsolidado> Contratos,
    IReadOnlyList<RelatorioMensalConsolidado> RelatoriosMensais,
    FotosConsolidadas Fotos,
    IReadOnlyList<DocumentoConsolidado> Documentos,
    RdoConsolidado Rdo);

/// <summary>
/// Capa. <c>GeradoEm</c> e a data de hoje em Sao Paulo (RelogioSaoPaulo); <c>NomeEmpresa</c> e null se a empresa nao foi cadastrada;
/// <c>NomeCliente</c> e o contratante da obra (texto livre informativo, ja limpo) e e null se nao informado (a linha "Cliente" some).
/// </summary>
public sealed record CapaConsolidada(
    string NomeObra,
    string? Endereco,
    string Status,
    DateOnly? DataInicio,
    DateOnly? DataPrevisaoTermino,
    decimal ValorContratado,
    DateOnly GeradoEm,
    string? NomeEmpresa,
    string? NomeCliente = null);

/// <summary>
/// Os mesmos numeros do dashboard do cliente (DashboardClienteService): avanco fisico, contratado, medido acumulado (medicoes
/// aprovadas ou com NF), restante (pode ser negativo) e total pago.
/// </summary>
public sealed record ResumoConsolidado(
    decimal AvancoFisicoPercentual,
    decimal ValorContratado,
    decimal ValorMedidoAcumulado,
    decimal ValorRestante,
    decimal TotalPago);

public sealed record EtapaConsolidada(
    string Nome,
    DateOnly? InicioPrevisto,
    DateOnly? FimPrevisto,
    DateOnly? InicioReal,
    DateOnly? FimReal,
    decimal PercentualConcluido,
    string Situacao);

/// <summary>Status em portugues: "Pendente de aprovacao", "Aprovada" ou "NF emitida". Itens sao os que o cliente ja ve na medicao.</summary>
public sealed record MedicaoConsolidada(
    int Numero,
    DateOnly Competencia,
    decimal ValorTotal,
    string Status,
    DateOnly? AprovadaEm,
    string? NumeroNf,
    DateOnly? NfEmitidaEm,
    IReadOnlyList<MedicaoItemConsolidado> Itens);

public sealed record MedicaoItemConsolidado(string Categoria, string Descricao, decimal Quantidade, decimal ValorTotal);

public sealed record ContratoConsolidado(
    string Numero,
    decimal ValorContratado,
    DateOnly? DataAssinatura,
    decimal TotalPago,
    decimal SaldoAPagar,
    IReadOnlyList<PagamentoConsolidado> Pagamentos);

public sealed record PagamentoConsolidado(DateOnly Data, decimal Valor, string? FormaPagamento, int? NumeroMedicao);

/// <summary>So relatorios publicados. <c>Paragrafos</c> e o Markdown convertido para texto simples (listas ficam com "•" ou "1.").</summary>
public sealed record RelatorioMensalConsolidado(string Titulo, DateOnly Competencia, IReadOnlyList<string> Paragrafos);

/// <summary>
/// <c>FotosIncluidas</c> = fotos com imagem tentada no PDF (ate o limite); <c>FotosAdicionaisNaoIncluidas</c> = as que passaram do
/// limite e entram so como legenda (situacao <see cref="FotoSituacao.NaoIncluida"/>).
/// </summary>
public sealed record FotosConsolidadas(
    IReadOnlyList<GrupoFotosConsolidado> Grupos,
    int FotosIncluidas,
    int FotosAdicionaisNaoIncluidas);

/// <summary>Um relatorio fotografico: rotulo ("Mensal: marco de 2026" ou "Etapa: Fundacao"), titulo e as fotos em ordem.</summary>
public sealed record GrupoFotosConsolidado(string Rotulo, string Titulo, IReadOnlyList<FotoConsolidada> Fotos);

public enum FotoSituacao
{
    /// <summary>Imagem baixada do armazenamento e embutida.</summary>
    Incluida,

    /// <summary>Falhou (download, tamanho ou orcamento de memoria): legenda e "(imagem indisponivel)".</summary>
    Indisponivel,

    /// <summary>Alem do limite de fotos: so a legenda, numa lista.</summary>
    NaoIncluida
}

/// <summary><c>Imagem</c> so e preenchida em <see cref="FotoSituacao.Incluida"/>. Nenhuma chave de armazenamento nem URL entra aqui.</summary>
public sealed record FotoConsolidada(string? Legenda, DateOnly? Data, FotoSituacao Situacao, byte[]? Imagem);

/// <summary>Lista de documentos tecnicos (sem embutir arquivos).</summary>
public sealed record DocumentoConsolidado(string Nome, string? Tipo, string? Etapa, DateOnly Data);

/// <summary>
/// RDOs em ordem cronologica crescente. <c>TotalNaObra</c> e quantos existem; se passou do limite, so os mais recentes entram e
/// <c>Truncado</c> e true.
/// </summary>
public sealed record RdoConsolidado(IReadOnlyList<RdoDiaConsolidado> Dias, int TotalNaObra, bool Truncado);

public sealed record RdoDiaConsolidado(
    DateOnly Data,
    string ClimaManha,
    string ClimaTarde,
    string Condicao,
    IReadOnlyList<RdoEquipeConsolidada> Equipe,
    int TotalPessoas,
    string ServicosExecutados);
// De proposito SEM ocorrencias nem observacoes: sao anotacoes internas e o PDF pode ir ao cliente (decisao do dono, 21/12).

public sealed record RdoEquipeConsolidada(string Funcao, int Quantidade);
