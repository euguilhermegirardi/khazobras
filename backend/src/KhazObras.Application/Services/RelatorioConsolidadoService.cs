using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Relatorios;
using KhazObras.Application.Validators;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Application.Services;

public enum RelatorioConsolidadoStatus
{
    Ok,
    ObraNaoEncontrada,

    /// <summary>O usuario do token nao existe mais (a auditoria tem FK para users): o endpoint responde 401.</summary>
    AtorInexistente,

    /// <summary>Todas as vagas de geracao ocupadas e a espera acabou: 429 com Retry-After.</summary>
    Ocupado,

    /// <summary>A geracao passou do tempo maximo: 504.</summary>
    TempoEsgotado
}

/// <param name="TotalRdo">RDOs que entraram no PDF.</param>
/// <param name="TotalFotos">Fotos com imagem tentada no PDF (ate 60).</param>
/// <param name="FotosIndisponiveis">Dessas, as que viraram "(imagem indisponivel)"; o endpoint registra um aviso.</param>
public sealed record RelatorioConsolidadoResultado(
    RelatorioConsolidadoStatus Status,
    byte[]? Pdf = null,
    string? NomeArquivo = null,
    int TotalRdo = 0,
    int TotalFotos = 0,
    int FotosIndisponiveis = 0);

/// <summary>
/// PDF consolidado final da obra (SPEC secao 7). O endpoint ja decidiu: obra (404) e <c>ObraAccessService</c> (403). Aqui, na ordem:
/// usuario do token existe (401) -> vaga de geracao (429) -> TODAS as leituras do banco, cada uma presa a <c>obra_id</c> -> so entao o
/// R2 (fotos) -> PDF (fora do thread da requisicao) -> auditoria (so contagens e nomes de secao).
///
/// O modelo so tem o que o cliente ja pode ver. Ficam FORA, de proposito: Financeiro (lancamentos de custo), Rentabilidade, KPIs,
/// Curva S, custo por categoria, margem, fornecedores, prestadores, estoque, pipeline, proximas acoes, notificacoes e fotos de RDO.
/// Nada e salvo no R2: o arquivo e gerado na hora.
/// </summary>
public sealed class RelatorioConsolidadoService
{
    public const string AcaoAuditoria = "relatorio_consolidado_gerado";
    private const string EntidadeAuditoria = "obra";

    private readonly IObraRepository _obras;
    private readonly IEmpresaRepository _empresas;
    private readonly DashboardClienteService _dashboard;
    private readonly IEtapaRepository _etapas;
    private readonly IMedicaoRepository _medicoes;
    private readonly IContratoRepository _contratos;
    private readonly IRelatorioMensalRepository _relatoriosMensais;
    private readonly IRelatorioFotograficoRepository _relatoriosFotograficos;
    private readonly IProjetoDocumentoRepository _documentos;
    private readonly IRdoRepository _rdos;
    private readonly IStorageService _storage;
    private readonly IRelatorioConsolidadoPdf _pdf;
    private readonly IUserRepository _usuarios;
    private readonly LogAuditoriaService _auditoria;
    private readonly RelatorioConsolidadoLimitador _limitador;
    private readonly TimeProvider _tempo;

    public RelatorioConsolidadoService(
        IObraRepository obras,
        IEmpresaRepository empresas,
        DashboardClienteService dashboard,
        IEtapaRepository etapas,
        IMedicaoRepository medicoes,
        IContratoRepository contratos,
        IRelatorioMensalRepository relatoriosMensais,
        IRelatorioFotograficoRepository relatoriosFotograficos,
        IProjetoDocumentoRepository documentos,
        IRdoRepository rdos,
        IStorageService storage,
        IRelatorioConsolidadoPdf pdf,
        IUserRepository usuarios,
        LogAuditoriaService auditoria,
        RelatorioConsolidadoLimitador limitador,
        TimeProvider tempo)
    {
        _obras = obras;
        _empresas = empresas;
        _dashboard = dashboard;
        _etapas = etapas;
        _medicoes = medicoes;
        _contratos = contratos;
        _relatoriosMensais = relatoriosMensais;
        _relatoriosFotograficos = relatoriosFotograficos;
        _documentos = documentos;
        _rdos = rdos;
        _storage = storage;
        _pdf = pdf;
        _usuarios = usuarios;
        _auditoria = auditoria;
        _limitador = limitador;
        _tempo = tempo;
    }

    public async Task<RelatorioConsolidadoResultado> GerarAsync(Guid obraId, Guid actorUserId, CancellationToken cancellationToken = default)
    {
        // Usuario do token inexistente: 401 antes de gastar CPU, R2 ou gravar auditoria.
        if (await _usuarios.GetByIdAsync(actorUserId) is null)
        {
            return new RelatorioConsolidadoResultado(RelatorioConsolidadoStatus.AtorInexistente);
        }

        var vaga = await _limitador.EntrarAsync(cancellationToken);
        if (vaga is null)
        {
            return new RelatorioConsolidadoResultado(RelatorioConsolidadoStatus.Ocupado);
        }

        using var limite = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limite.CancelAfter(_limitador.TempoMaximo);

        Task<byte[]>? geracao = null;
        try
        {
            var montagem = await MontarAsync(obraId, limite.Token);
            if (montagem is null)
            {
                return new RelatorioConsolidadoResultado(RelatorioConsolidadoStatus.ObraNaoEncontrada);
            }

            var modelo = montagem.Modelo;
            var token = limite.Token;

            // CPU pesada fora do thread da requisicao.
            geracao = Task.Run(() => _pdf.Gerar(modelo, token), CancellationToken.None);
            var pdf = await geracao.WaitAsync(token);

            var detalhes = JsonSerializer.Serialize(new
            {
                secoes = RelatorioConsolidadoSecoes.Nomes,
                totalRdo = modelo.Rdo.Dias.Count,
                totalFotos = modelo.Fotos.FotosIncluidas
            });
            await _auditoria.RegistrarAsync(actorUserId, AcaoAuditoria, EntidadeAuditoria, obraId, detalhes);

            return new RelatorioConsolidadoResultado(
                RelatorioConsolidadoStatus.Ok,
                pdf,
                RelatorioConsolidadoNomeArquivo.Montar(modelo.Capa.NomeObra, modelo.Capa.GeradoEm),
                modelo.Rdo.Dias.Count,
                modelo.Fotos.FotosIncluidas,
                montagem.FotosIndisponiveis);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            // Nao foi o cliente que desistiu: estourou o tempo maximo.
            return new RelatorioConsolidadoResultado(RelatorioConsolidadoStatus.TempoEsgotado);
        }
        finally
        {
            if (geracao is { IsCompleted: false })
            {
                // A requisicao desistiu, mas o PDF ainda esta sendo gerado: a vaga so volta quando ele terminar.
                _ = geracao.ContinueWith(static (_, estado) => ((IDisposable)estado!).Dispose(), vaga, TaskScheduler.Default);
            }
            else
            {
                vaga.Dispose();
            }
        }
    }

    private sealed record Montagem(RelatorioConsolidadoModelo Modelo, int FotosIndisponiveis);

    private async Task<Montagem?> MontarAsync(Guid obraId, CancellationToken ct)
    {
        // ---- Banco: toda leitura presa a obra_id (nunca varre outras obras). ----
        var obra = await _obras.GetByIdAsync(obraId);
        if (obra is null)
        {
            return null;
        }

        ct.ThrowIfCancellationRequested();
        var empresa = await _empresas.GetAsync(ct);
        var dashboard = await _dashboard.GetAsync(obraId, ct);
        if (dashboard is null)
        {
            return null;
        }

        var etapas = await _etapas.GetByObraIdAsync(obraId);
        ct.ThrowIfCancellationRequested();
        var medicoes = await _medicoes.GetByObraIdAsync(obraId);
        var contratos = await _contratos.GetByObraIdAsync(obraId);
        var contratosComPagamentos = new List<(Contrato Contrato, IReadOnlyList<Pagamento> Pagamentos)>();
        foreach (var contrato in contratos)
        {
            ct.ThrowIfCancellationRequested();
            contratosComPagamentos.Add((contrato, await _contratos.GetPagamentosAsync(contrato.Id, obraId)));
        }

        // So os publicados, filtrados no SQL.
        var mensais = await _relatoriosMensais.GetPublishedByObraIdAsync(obraId);
        var relatoriosFotograficos = await _relatoriosFotograficos.GetByObraIdAsync(obraId);
        var documentos = await _documentos.GetByObraIdAsync(obraId);
        ct.ThrowIfCancellationRequested();

        // Os mais recentes primeiro (limite no SQL); o PDF mostra em ordem cronologica crescente.
        var (rdos, totalRdo) = await _rdos.GetPagedAsync(obraId, null, null, 0, RelatorioConsolidadoLimites.MaxRdos, ct);

        var nomeEtapa = etapas.ToDictionary(e => e.Id, e => TextoSeguro.LimparLinha(e.Nome));
        var ordemEtapa = etapas.ToDictionary(e => e.Id, e => e.Ordem);

        // ---- Armazenamento (R2): por ultimo, depois de todo o acesso e de todas as leituras. ----
        var (fotos, indisponiveis) = await MontarFotosAsync(relatoriosFotograficos, nomeEtapa, ordemEtapa, ct);

        var valores = dashboard.Valores;
        var modelo = new RelatorioConsolidadoModelo(
            new CapaConsolidada(
                TextoSeguro.LimparLinha(obra.Nome),
                TextoSeguro.LimparOpcional(obra.Endereco),
                RotuloObra(obra.Status),
                obra.DataInicio,
                obra.DataPrevisaoTermino,
                obra.ValorContratado,
                RelogioSaoPaulo.Hoje(_tempo),
                TextoSeguro.LimparOpcional(empresa?.Nome),
                ClienteDaCapa(obra.ClienteNome)),
            new ResumoConsolidado(
                dashboard.AvancoFisicoPercentual,
                valores.ValorContratado,
                valores.ValorMedidoAcumulado,
                valores.ValorRestante,
                valores.TotalPago),
            etapas
                .OrderBy(e => e.Ordem)
                .Select(e => new EtapaConsolidada(
                    TextoSeguro.LimparLinha(e.Nome),
                    e.DataInicioPrevista, e.DataFimPrevista, e.DataInicioReal, e.DataFimReal,
                    e.PercentualConcluido, RotuloEtapa(e.Status)))
                .ToList(),
            medicoes
                .OrderBy(m => m.Numero)
                .Select(m => new MedicaoConsolidada(
                    m.Numero,
                    m.Competencia,
                    m.ValorTotal,
                    RotuloMedicao(m.Status),
                    m.ApprovedAt is { } aprovada ? RelogioSaoPaulo.DataLocal(aprovada) : null,
                    TextoSeguro.LimparOpcional(m.NfNumber),
                    m.NfIssuedAt is { } emitida ? RelogioSaoPaulo.DataLocal(emitida) : null,
                    m.Itens
                        .Select(i => new MedicaoItemConsolidado(
                            RotuloItem(i.Tipo), TextoSeguro.LimparLinha(i.Descricao), i.Quantidade, i.ValorTotal))
                        .ToList()))
                .ToList(),
            contratosComPagamentos
                .Select(c => new ContratoConsolidado(
                    TextoSeguro.LimparLinha(c.Contrato.Numero),
                    c.Contrato.ValorContratado,
                    c.Contrato.DataAssinatura,
                    c.Contrato.TotalPago,
                    c.Contrato.ValorContratado - c.Contrato.TotalPago,
                    c.Pagamentos
                        .OrderBy(p => p.DataPagamento)
                        .Select(p => new PagamentoConsolidado(
                            p.DataPagamento, p.Valor, TextoSeguro.LimparOpcional(p.FormaPagamento), p.ReferenteMedicaoNumero))
                        .ToList()))
                .ToList(),
            mensais
                .OrderBy(r => r.Competencia)
                .Select(r => new RelatorioMensalConsolidado(
                    "Relatório mensal — " + FormatoPtBr.MesAno(r.Competencia),
                    r.Competencia,
                    MarkdownTextoSimples.Converter(r.Conteudo)))
                .ToList(),
            fotos,
            documentos
                .Select(d => new DocumentoConsolidado(
                    TextoSeguro.LimparLinha(d.Nome),
                    TextoSeguro.LimparOpcional(d.TipoDocumento),
                    d.EtapaId is { } etapaId && nomeEtapa.TryGetValue(etapaId, out var nome) ? nome : null,
                    RelogioSaoPaulo.DataLocal(d.UploadedAt)))
                .OrderBy(d => d.Data)
                .ThenBy(d => d.Nome, StringComparer.Ordinal)
                .ToList(),
            new RdoConsolidado(
                rdos
                    .OrderBy(r => r.Data)
                    .Select(ParaRdo)
                    .ToList(),
                totalRdo,
                totalRdo > rdos.Count));

        return new Montagem(modelo, indisponiveis);
    }

    // Fotos: ordem dos relatorios = mensais (por competencia), depois por etapa (na ordem das etapas); dentro de cada um, ordem da foto.
    // As primeiras MaxFotos recebem imagem (baixada em sequencia); as demais entram so como legenda.
    private async Task<(FotosConsolidadas Fotos, int Indisponiveis)> MontarFotosAsync(
        IReadOnlyList<RelatorioFotografico> relatorios,
        IReadOnlyDictionary<Guid, string> nomeEtapa,
        IReadOnlyDictionary<Guid, int> ordemEtapa,
        CancellationToken ct)
    {
        var ordenados = relatorios
            .OrderBy(r => r.Tipo == "mensal" ? 0 : 1)
            .ThenBy(r => r.Competencia ?? DateOnly.MaxValue)
            .ThenBy(r => r.EtapaId is { } id && ordemEtapa.TryGetValue(id, out var ordem) ? ordem : int.MaxValue)
            .ThenBy(r => r.CreatedAt)
            .ThenBy(r => r.Id)
            .ToList();

        var grupos = new List<GrupoFotosConsolidado>();
        var posicao = 0;
        var incluidas = 0;
        var adicionais = 0;
        var indisponiveis = 0;
        long bytesTotal = 0;

        foreach (var relatorio in ordenados)
        {
            var fotosDoGrupo = new List<FotoConsolidada>();
            foreach (var foto in relatorio.Fotos
                         .OrderBy(f => f.Ordem)
                         .ThenBy(f => f.DataFoto ?? DateOnly.MaxValue)
                         .ThenBy(f => f.CreatedAt)
                         .ThenBy(f => f.Id))
            {
                ct.ThrowIfCancellationRequested();
                var legenda = TextoSeguro.LimparOpcional(foto.Descricao);

                if (posicao >= RelatorioConsolidadoLimites.MaxFotos)
                {
                    adicionais++;
                    fotosDoGrupo.Add(new FotoConsolidada(legenda, foto.DataFoto, FotoSituacao.NaoIncluida, null));
                    continue;
                }

                posicao++;
                incluidas++;

                var bytes = await LerImagemAsync(foto.StorageKey, ct);
                // Dimensoes lidas so do cabecalho, ANTES de entregar ao QuestPDF/SkiaSharp (que decodifica tudo): anti decompression bomb.
                if (bytes is null
                    || bytesTotal + bytes.Length > RelatorioConsolidadoLimites.MaxBytesTotalFotos
                    || !ImagemDimensoes.DentroDoLimite(bytes))
                {
                    indisponiveis++;
                    fotosDoGrupo.Add(new FotoConsolidada(legenda, foto.DataFoto, FotoSituacao.Indisponivel, null));
                    continue;
                }

                bytesTotal += bytes.Length;
                fotosDoGrupo.Add(new FotoConsolidada(legenda, foto.DataFoto, FotoSituacao.Incluida, bytes));
            }

            grupos.Add(new GrupoFotosConsolidado(
                RotuloGrupoFotos(relatorio, nomeEtapa),
                TextoSeguro.LimparLinha(relatorio.Titulo),
                fotosDoGrupo));
        }

        return (new FotosConsolidadas(grupos, incluidas, adicionais), indisponiveis);
    }

    // Baixa pela API de armazenamento (nunca URL publica), com teto de bytes. Qualquer falha (exceto cancelamento) = null.
    private async Task<byte[]?> LerImagemAsync(string storageKey, CancellationToken ct)
    {
        try
        {
            await using var stream = await _storage.DownloadAsync(storageKey).WaitAsync(ct);
            using var memoria = new MemoryStream();
            var buffer = new byte[81920];
            int lidos;
            while ((lidos = await stream.ReadAsync(buffer, ct)) > 0)
            {
                if (memoria.Length + lidos > RelatorioConsolidadoLimites.MaxBytesPorFoto)
                {
                    return null;
                }

                memoria.Write(buffer, 0, lidos);
            }

            return memoria.Length == 0 ? null : memoria.ToArray();
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception)
        {
            return null;
        }
    }

    // Cliente/contratante: texto livre de UMA linha (celula da capa). Limpo por TextoSeguro; vazio depois de limpar = null (a linha some).
    private static string? ClienteDaCapa(string? clienteNome)
    {
        var limpo = TextoSeguro.LimparLinha(clienteNome);
        return limpo.Length == 0 ? null : limpo;
    }

    private static RdoDiaConsolidado ParaRdo(Rdo r) => new(
        r.Data,
        RotuloClima(r.ClimaManha),
        RotuloClima(r.ClimaTarde),
        RotuloCondicao(r.CondicaoTrabalho),
        r.Equipe.Select(e => new RdoEquipeConsolidada(TextoSeguro.LimparLinha(e.Funcao), e.Quantidade)).ToList(),
        RdoRegras.TotalPessoas(r.Equipe),
        // Ocorrencias e observacoes NAO entram: anotacoes internas, e o PDF pode ser entregue ao cliente.
        TextoSeguro.Limpar(r.ServicosExecutados).Trim());

    private static string RotuloGrupoFotos(RelatorioFotografico r, IReadOnlyDictionary<Guid, string> nomeEtapa)
    {
        if (r.Tipo == "mensal")
        {
            return r.Competencia is { } c ? "Mensal: " + FormatoPtBr.MesAno(c) : "Mensal";
        }

        return r.EtapaId is { } id && nomeEtapa.TryGetValue(id, out var nome) ? "Etapa: " + nome : "Etapa";
    }

    private static string RotuloObra(ObraStatus status) => status switch
    {
        ObraStatus.Concluida => "Concluída",
        ObraStatus.Pausada => "Pausada",
        _ => "Em andamento"
    };

    private static string RotuloEtapa(string status) => status switch
    {
        "em_andamento" => "Em andamento",
        "concluida" => "Concluída",
        _ => "Não iniciada"
    };

    private static string RotuloMedicao(MedicaoStatus status) => status switch
    {
        MedicaoStatus.Approved => "Aprovada",
        MedicaoStatus.InvoiceIssued => "NF emitida",
        _ => "Pendente de aprovação"
    };

    private static string RotuloItem(ItemTipo tipo) => tipo switch
    {
        ItemTipo.MaoDeObra => "Mão de obra",
        ItemTipo.Equipamento => "Equipamento",
        _ => "Material"
    };

    private static string RotuloClima(string clima) => clima switch
    {
        Rdo.ClimaNublado => "nublado",
        Rdo.ClimaChuva => "chuva",
        Rdo.ClimaChuvaForte => "chuva forte",
        _ => "sol"
    };

    private static string RotuloCondicao(string condicao) => condicao switch
    {
        Rdo.CondicaoParcial => "parcial",
        Rdo.CondicaoParalisado => "paralisado",
        _ => "normal"
    };
}
