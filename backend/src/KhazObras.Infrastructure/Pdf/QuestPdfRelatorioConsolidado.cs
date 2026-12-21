using KhazObras.Application.Abstractions;
using KhazObras.Application.Relatorios;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace KhazObras.Infrastructure.Pdf;

/// <summary>
/// Adaptador do PDF consolidado sobre o QuestPDF (licenca Community: gratuita para quem fatura menos de US$ 1 milhao por ano; o dono
/// precisa confirmar que se aplica, ver CHANGELOG e docs/DEPLOY-RENDER.md). Usa a fonte padrao do QuestPDF (Lato, embutida no
/// pacote, com os acentos do portugues). No Linux o SkiaSharp precisa de libfontconfig1 (instalada no backend/Dockerfile).
/// Toda a configuracao global do QuestPDF acontece UMA vez, no construtor estatico.
/// </summary>
public sealed class QuestPdfRelatorioConsolidado : IRelatorioConsolidadoPdf
{
    static QuestPdfRelatorioConsolidado()
    {
        QuestPDF.Settings.License = LicenseType.Community;

        // Um glifo ausente (emoji numa legenda, por exemplo) vira um quadrado em vez de derrubar o PDF inteiro.
        QuestPDF.Settings.CheckIfAllTextGlyphsAreAvailable = false;
    }

    public byte[] Gerar(RelatorioConsolidadoModelo modelo, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(modelo);
        cancellationToken.ThrowIfCancellationRequested();

        // Decodifica as imagens ANTES de compor: uma foto corrompida vira "(imagem indisponivel)" aqui, e nao uma excecao no meio
        // da geracao que derrubaria o documento todo.
        var imagens = new Dictionary<object, Image>(ReferenceEqualityComparer.Instance);
        try
        {
            foreach (var grupo in modelo.Fotos.Grupos)
            {
                foreach (var foto in grupo.Fotos)
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    if (foto.Situacao != FotoSituacao.Incluida || foto.Imagem is not { Length: > 0 } bytes)
                    {
                        continue;
                    }

                    // Defesa em profundidade (o servico ja filtra): so cabecalho, antes de qualquer decodificacao.
                    if (!ImagemDimensoes.DentroDoLimite(bytes))
                    {
                        continue;
                    }

                    try
                    {
                        imagens[foto] = Image.FromBinaryData(bytes);
                    }
                    catch (Exception)
                    {
                        // Sem entrada no dicionario = o documento mostra a legenda e "(imagem indisponivel)".
                    }
                }
            }

            cancellationToken.ThrowIfCancellationRequested();
            return new Documento(modelo, imagens).GeneratePdf();
        }
        finally
        {
            foreach (var imagem in imagens.Values)
            {
                // Via object: compila mesmo que o tipo Image da versao instalada seja selado e nao implemente IDisposable.
                ((object)imagem as IDisposable)?.Dispose();
            }
        }
    }

    private sealed class Documento : IDocument
    {
        private const string CorTitulo = "#1F3A5F";
        private const string CorSecundaria = "#666666";
        private const string CorLinha = "#DDDDDD";
        private const string CorCabecalho = "#EEF1F5";
        private const string SemRegistros = "Sem registros.";

        private readonly RelatorioConsolidadoModelo _m;
        private readonly Dictionary<object, Image> _imagens;

        public Documento(RelatorioConsolidadoModelo modelo, Dictionary<object, Image> imagens)
        {
            _m = modelo;
            _imagens = imagens;
        }

        public DocumentMetadata GetMetadata() => new()
        {
            Title = "Relatório consolidado - " + _m.Capa.NomeObra,
            Author = _m.Capa.NomeEmpresa ?? "KhazObras",
            Creator = "KhazObras",
            Producer = "KhazObras"
        };

        public DocumentSettings GetSettings() => new()
        {
            // Reduz o tamanho do arquivo: fotos de celular sao redimensionadas para a largura da coluna (~144 dpi).
            ImageRasterDpi = 144,
            ImageCompressionQuality = ImageCompressionQuality.Medium,
            CompressDocument = true
        };

        public void Compose(IDocumentContainer container)
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.MarginHorizontal(40);
                page.MarginVertical(36);
                page.DefaultTextStyle(x => x.FontSize(10).LineHeight(1.3f));

                page.Header().Text("Relatório consolidado da obra").FontSize(8).FontColor(CorSecundaria);

                page.Content().PaddingVertical(8).Column(col =>
                {
                    col.Spacing(6);

                    Capa(col);
                    col.Item().PageBreak();
                    Resumo(col);
                    Etapas(col);
                    Medicoes(col);
                    Contratos(col);
                    RelatoriosMensais(col);
                    Fotos(col);
                    Documentos(col);
                    Rdo(col);
                });

                page.Footer().Row(row =>
                {
                    row.RelativeItem().Text(_m.Capa.NomeObra).FontSize(8).FontColor(CorSecundaria);
                    row.AutoItem().Text(texto =>
                    {
                        texto.DefaultTextStyle(x => x.FontSize(8).FontColor(CorSecundaria));
                        texto.Span("Página ");
                        texto.CurrentPageNumber();
                        texto.Span(" de ");
                        texto.TotalPages();
                    });
                });
            });
        }

        // ---------- Secoes ----------

        private void Capa(ColumnDescriptor col)
        {
            var capa = _m.Capa;

            col.Item().PaddingTop(120).Text(capa.NomeEmpresa ?? string.Empty).FontSize(12).FontColor(CorSecundaria);
            col.Item().Text("Relatório consolidado da obra").FontSize(26).Bold().FontColor(CorTitulo);
            col.Item().PaddingBottom(16).Text(capa.NomeObra).FontSize(20).SemiBold();

            var linhas = new List<string[]>();
            if (!string.IsNullOrWhiteSpace(capa.NomeCliente))
            {
                // Texto livre informativo (ja limpo por TextoSeguro); a linha some quando nao ha cliente.
                linhas.Add(["Cliente", capa.NomeCliente]);
            }

            linhas.Add(["Endereço", capa.Endereco ?? "—"]);
            linhas.Add(["Situação", capa.Status]);
            linhas.Add(["Início", FormatoPtBr.Data(capa.DataInicio)]);
            linhas.Add(["Previsão de término", FormatoPtBr.Data(capa.DataPrevisaoTermino)]);
            linhas.Add(["Valor contratado", FormatoPtBr.Moeda(capa.ValorContratado)]);
            linhas.Add(["Gerado em", FormatoPtBr.Data(capa.GeradoEm)]);

            col.Item().Element(c => Tabela(c, [("Informação", 2f, false), ("Dados", 5f, false)], linhas));
        }

        private void Resumo(ColumnDescriptor col)
        {
            Titulo(col, "1. Resumo e avanço físico");
            var r = _m.Resumo;
            col.Item().Element(c => Tabela(c,
                [("Indicador", 4f, false), ("Valor", 3f, true)],
                [
                    ["Avanço físico geral", FormatoPtBr.Percentual(r.AvancoFisicoPercentual)],
                    ["Valor contratado", FormatoPtBr.Moeda(r.ValorContratado)],
                    ["Valor medido acumulado (aprovado)", FormatoPtBr.Moeda(r.ValorMedidoAcumulado)],
                    ["Saldo a medir", FormatoPtBr.Moeda(r.ValorRestante)],
                    ["Total pago pelo cliente", FormatoPtBr.Moeda(r.TotalPago)]
                ]));
        }

        private void Etapas(ColumnDescriptor col)
        {
            Titulo(col, "2. Etapas");
            if (_m.Etapas.Count == 0)
            {
                Vazio(col);
                return;
            }

            col.Item().Element(c => Tabela(c,
                [("Etapa", 4f, false), ("Previsto", 3f, false), ("Real", 3f, false), ("Concl.", 1.4f, true), ("Situação", 2.2f, false)],
                _m.Etapas.Select(e => new[]
                {
                    e.Nome,
                    FormatoPtBr.Data(e.InicioPrevisto) + " a " + FormatoPtBr.Data(e.FimPrevisto),
                    FormatoPtBr.Data(e.InicioReal) + " a " + FormatoPtBr.Data(e.FimReal),
                    FormatoPtBr.Percentual(e.PercentualConcluido),
                    e.Situacao
                })));
        }

        private void Medicoes(ColumnDescriptor col)
        {
            Titulo(col, "3. Medições");
            if (_m.Medicoes.Count == 0)
            {
                Vazio(col);
                return;
            }

            foreach (var medicao in _m.Medicoes)
            {
                col.Item().PaddingTop(6).Column(bloco =>
                {
                    bloco.Spacing(2);
                    bloco.Item().Text(texto =>
                    {
                        texto.Span($"Medição nº {medicao.Numero}").Bold();
                        texto.Span($" · competência {FormatoPtBr.MesAno(medicao.Competencia)} · ");
                        texto.Span(FormatoPtBr.Moeda(medicao.ValorTotal)).Bold();
                        texto.Span(" · " + medicao.Status);
                    });

                    var detalhes = new List<string>();
                    if (medicao.AprovadaEm is { } aprovada)
                    {
                        detalhes.Add("Aprovada em " + FormatoPtBr.Data(aprovada));
                    }

                    if (medicao.NumeroNf is not null || medicao.NfEmitidaEm is not null)
                    {
                        detalhes.Add("NF " + (medicao.NumeroNf ?? "s/n") + " emitida em " + FormatoPtBr.Data(medicao.NfEmitidaEm));
                    }

                    if (detalhes.Count > 0)
                    {
                        bloco.Item().Text(string.Join(" · ", detalhes)).FontSize(9).FontColor(CorSecundaria);
                    }

                    if (medicao.Itens.Count > 0)
                    {
                        bloco.Item().Element(c => Tabela(c,
                            [("Categoria", 2f, false), ("Descrição", 5f, false), ("Qtd.", 1.2f, true), ("Valor", 2.4f, true)],
                            medicao.Itens.Select(i => new[]
                            {
                                i.Categoria, i.Descricao, FormatoPtBr.Quantidade(i.Quantidade), FormatoPtBr.Moeda(i.ValorTotal)
                            })));
                    }
                });
            }
        }

        private void Contratos(ColumnDescriptor col)
        {
            Titulo(col, "4. Contratos e pagamentos recebidos");
            if (_m.Contratos.Count == 0)
            {
                Vazio(col);
                return;
            }

            foreach (var contrato in _m.Contratos)
            {
                col.Item().PaddingTop(6).Column(bloco =>
                {
                    bloco.Spacing(2);
                    bloco.Item().Text(texto =>
                    {
                        texto.Span($"Contrato {contrato.Numero}").Bold();
                        texto.Span($" · assinado em {FormatoPtBr.Data(contrato.DataAssinatura)}");
                    });
                    bloco.Item().Text(
                        $"Contratado {FormatoPtBr.Moeda(contrato.ValorContratado)} · pago {FormatoPtBr.Moeda(contrato.TotalPago)} · saldo {FormatoPtBr.Moeda(contrato.SaldoAPagar)}")
                        .FontSize(9).FontColor(CorSecundaria);

                    if (contrato.Pagamentos.Count == 0)
                    {
                        bloco.Item().Text("Nenhum pagamento registrado.").FontSize(9).Italic();
                        return;
                    }

                    bloco.Item().Element(c => Tabela(c,
                        [("Data", 2f, false), ("Valor", 2.5f, true), ("Forma", 3f, false), ("Medição", 1.8f, true)],
                        contrato.Pagamentos.Select(p => new[]
                        {
                            FormatoPtBr.Data(p.Data),
                            FormatoPtBr.Moeda(p.Valor),
                            p.FormaPagamento ?? "—",
                            p.NumeroMedicao is { } n ? "nº " + n : "—"
                        })));
                });
            }
        }

        private void RelatoriosMensais(ColumnDescriptor col)
        {
            Titulo(col, "5. Relatórios mensais");
            if (_m.RelatoriosMensais.Count == 0)
            {
                Vazio(col);
                return;
            }

            foreach (var relatorio in _m.RelatoriosMensais)
            {
                col.Item().PaddingTop(6).Text(relatorio.Titulo).FontSize(11).Bold();
                if (relatorio.Paragrafos.Count == 0)
                {
                    col.Item().Text("(Relatório sem conteúdo.)").Italic().FontColor(CorSecundaria);
                    continue;
                }

                foreach (var paragrafo in relatorio.Paragrafos)
                {
                    col.Item().Text(paragrafo);
                }
            }
        }

        private void Fotos(ColumnDescriptor col)
        {
            Titulo(col, "6. Relatório fotográfico");
            if (_m.Fotos.Grupos.Count == 0)
            {
                Vazio(col);
                return;
            }

            foreach (var grupo in _m.Fotos.Grupos)
            {
                col.Item().PaddingTop(8).Text(texto =>
                {
                    // Text(Action<TextDescriptor>) devolve void: o estilo vai no DefaultTextStyle, nao encadeado.
                    texto.DefaultTextStyle(x => x.FontSize(11));
                    texto.Span(grupo.Rotulo + " · ").FontColor(CorSecundaria);
                    texto.Span(grupo.Titulo).Bold();
                });

                if (grupo.Fotos.Count == 0)
                {
                    col.Item().Text(SemRegistros).Italic().FontColor(CorSecundaria);
                    continue;
                }

                foreach (var foto in grupo.Fotos.Where(f => f.Situacao != FotoSituacao.NaoIncluida))
                {
                    col.Item().ShowEntire().Column(bloco =>
                    {
                        bloco.Spacing(2);
                        if (foto.Situacao == FotoSituacao.Incluida && _imagens.TryGetValue(foto, out var imagem))
                        {
                            // Largura da coluna, altura limitada; a proporcao e mantida.
                            bloco.Item().MaxHeight(280).Image(imagem).FitArea();
                            bloco.Item().Text(Legenda(foto)).FontSize(9);
                        }
                        else
                        {
                            bloco.Item().Text(Legenda(foto) + " (imagem indisponível)").FontSize(9).Italic();
                        }
                    });
                }

                var extras = grupo.Fotos.Where(f => f.Situacao == FotoSituacao.NaoIncluida).ToList();
                if (extras.Count > 0)
                {
                    col.Item().PaddingTop(4).Text("Legendas das demais fotos deste relatório:").FontSize(9).SemiBold();
                    foreach (var foto in extras)
                    {
                        col.Item().Text("• " + Legenda(foto)).FontSize(9);
                    }
                }
            }

            if (_m.Fotos.FotosAdicionaisNaoIncluidas > 0)
            {
                col.Item().PaddingTop(8).Text(
                    $"{_m.Fotos.FotosAdicionaisNaoIncluidas} fotos adicionais não incluídas (limite de {RelatorioConsolidadoLimites.MaxFotos} imagens no PDF; só as legendas foram listadas).")
                    .Italic().FontColor(CorSecundaria);
            }
        }

        private void Documentos(ColumnDescriptor col)
        {
            Titulo(col, "7. Projetos e documentos técnicos");
            if (_m.Documentos.Count == 0)
            {
                Vazio(col);
                return;
            }

            col.Item().Element(c => Tabela(c,
                [("Documento", 5f, false), ("Tipo", 2.5f, false), ("Etapa", 3f, false), ("Data", 2f, false)],
                _m.Documentos.Select(d => new[] { d.Nome, d.Tipo ?? "—", d.Etapa ?? "—", FormatoPtBr.Data(d.Data) })));
        }

        private void Rdo(ColumnDescriptor col)
        {
            Titulo(col, "8. Diário de obra (RDO)");
            if (_m.Rdo.Dias.Count == 0)
            {
                Vazio(col);
                return;
            }

            if (_m.Rdo.Truncado)
            {
                col.Item().Text(
                    $"A obra tem {_m.Rdo.TotalNaObra} RDOs; este relatório traz os {_m.Rdo.Dias.Count} mais recentes, em ordem cronológica.")
                    .Italic().FontColor(CorSecundaria);
            }

            foreach (var dia in _m.Rdo.Dias)
            {
                col.Item().PaddingTop(8).Column(bloco =>
                {
                    bloco.Spacing(2);
                    bloco.Item().Text(texto =>
                    {
                        texto.Span(FormatoPtBr.Data(dia.Data)).Bold().FontSize(11);
                        texto.Span(" · condição de trabalho: " + dia.Condicao);
                    });
                    bloco.Item().Text($"Clima: manhã {dia.ClimaManha}, tarde {dia.ClimaTarde}").FontSize(9).FontColor(CorSecundaria);

                    if (dia.Equipe.Count > 0)
                    {
                        bloco.Item().Element(c => Tabela(c,
                            [("Função", 6f, false), ("Quantidade", 2f, true)],
                            dia.Equipe.Select(e => new[] { e.Funcao, e.Quantidade.ToString(System.Globalization.CultureInfo.InvariantCulture) })));
                    }

                    bloco.Item().Text($"Total de pessoas: {dia.TotalPessoas}").FontSize(9);
                    Campo(bloco, "Serviços executados", dia.ServicosExecutados);
                });
            }
        }

        // ---------- Pecas ----------

        private static void Campo(ColumnDescriptor bloco, string rotulo, string? valor)
        {
            if (string.IsNullOrWhiteSpace(valor))
            {
                return;
            }

            bloco.Item().Text(texto =>
            {
                texto.Span(rotulo + ": ").SemiBold();
                texto.Span(valor);
            });
        }

        private static string Legenda(FotoConsolidada foto)
        {
            var legenda = string.IsNullOrWhiteSpace(foto.Legenda) ? "Foto sem legenda" : foto.Legenda;
            return foto.Data is { } data ? legenda + " — " + FormatoPtBr.Data(data) : legenda;
        }

        private static void Titulo(ColumnDescriptor col, string texto) =>
            col.Item().PaddingTop(14).BorderBottom(1).BorderColor(CorTitulo).PaddingBottom(2)
                .Text(texto).FontSize(14).Bold().FontColor(CorTitulo);

        private static void Vazio(ColumnDescriptor col) =>
            col.Item().Text(SemRegistros).Italic().FontColor(CorSecundaria);

        private static IContainer CelulaCabecalho(IContainer c) =>
            c.Background(CorCabecalho).BorderBottom(1).BorderColor(CorLinha).PaddingVertical(3).PaddingHorizontal(4);

        private static IContainer Celula(IContainer c) =>
            c.BorderBottom(0.5f).BorderColor(CorLinha).PaddingVertical(3).PaddingHorizontal(4);

        private static void Tabela(
            IContainer container,
            (string Titulo, float Largura, bool Direita)[] colunas,
            IEnumerable<string[]> linhas)
        {
            container.Table(tabela =>
            {
                tabela.ColumnsDefinition(definicao =>
                {
                    foreach (var coluna in colunas)
                    {
                        definicao.RelativeColumn(coluna.Largura);
                    }
                });

                // O alinhamento a direita vai no container da celula (IContainer.AlignRight), nao no descritor do texto.
                tabela.Header(cabecalho =>
                {
                    foreach (var coluna in colunas)
                    {
                        var celula = cabecalho.Cell().Element(CelulaCabecalho);
                        if (coluna.Direita)
                        {
                            celula = celula.AlignRight();
                        }

                        celula.Text(coluna.Titulo).FontSize(9).Bold();
                    }
                });

                foreach (var linha in linhas)
                {
                    for (var i = 0; i < colunas.Length; i++)
                    {
                        var celula = tabela.Cell().Element(Celula);
                        if (colunas[i].Direita)
                        {
                            celula = celula.AlignRight();
                        }

                        celula.Text(i < linha.Length ? linha[i] : string.Empty).FontSize(9);
                    }
                }
            });
        }
    }
}
