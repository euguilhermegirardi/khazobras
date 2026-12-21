using System.Text;
using KhazObras.Application.Relatorios;
using KhazObras.Infrastructure.Pdf;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>
/// Usa o ADAPTADOR REAL do QuestPDF (SkiaSharp, bibliotecas nativas e fontes do sistema). Pensado para o Mac do dono; em Linux sem
/// <c>libfontconfig1</c> (por exemplo um CI enxuto) pode falhar ao carregar a biblioteca nativa, e nao por culpa do codigo.
/// Fica numa classe separada, marcada com o Trait <c>Categoria=PdfNativo</c>, para poder ser desligada sem tocar no resto da suite:
///   dotnet test backend/tests/KhazObras.Security.Tests --filter "Categoria!=PdfNativo"
/// e rodada sozinha com:
///   dotnet test backend/tests/KhazObras.Security.Tests --filter "Categoria=PdfNativo"
/// Os testes HTTP usam um gerador falso e NAO dependem destas bibliotecas.
/// </summary>
[Trait("Categoria", "PdfNativo")]
public sealed class RelatorioConsolidadoPdfNativoTests
{
    // PNG 1x1 valido (se o decodificador recusar, o adaptador cai no "(imagem indisponivel)" e o PDF sai igual: o teste vale nos dois casos).
    private static readonly byte[] Png1x1 = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==");

    private static RelatorioConsolidadoModelo ModeloVazio() => new(
        new CapaConsolidada("Obra Vazia", null, "Em andamento", null, null, 0m, new DateOnly(2026, 10, 20), null),
        new ResumoConsolidado(0m, 0m, 0m, 0m, 0m),
        [],
        [],
        [],
        [],
        new FotosConsolidadas([], 0, 0),
        [],
        new RdoConsolidado([], 0, false));

    private static RelatorioConsolidadoModelo ModeloCompleto() => new(
        new CapaConsolidada(
            "Edifício São João — Ação & \"Cia\"", "Rua das Flores, 100 — São Paulo/SP", "Concluída",
            new DateOnly(2026, 1, 5), new DateOnly(2026, 12, 20), 1500000.50m, new DateOnly(2026, 10, 20), "Khaz Engenharia",
            "Construtora Ação & Filhos Ltda"),
        new ResumoConsolidado(70m, 1500000.50m, 100000m, 1400000.50m, 100000m),
        [new EtapaConsolidada("Fundação", new DateOnly(2026, 1, 5), new DateOnly(2026, 3, 1), new DateOnly(2026, 1, 8), null, 100m, "Concluída")],
        [
            new MedicaoConsolidada(
                1, new DateOnly(2026, 3, 1), 100000m, "NF emitida", new DateOnly(2026, 4, 1), "NF-123", new DateOnly(2026, 4, 5),
                [new MedicaoItemConsolidado("Mão de obra", "Equipe de fundação", 10m, 50000m)]),
            new MedicaoConsolidada(2, new DateOnly(2026, 4, 1), 50000m, "Pendente de aprovação", null, null, null, [])
        ],
        [
            new ContratoConsolidado(
                "CT-001", 1500000.50m, new DateOnly(2026, 1, 2), 100000m, 1400000.50m,
                [new PagamentoConsolidado(new DateOnly(2026, 4, 20), 100000m, "PIX", 1)]),
            new ContratoConsolidado("CT-002", 10m, null, 0m, 10m, [])
        ],
        [new RelatorioMensalConsolidado("Relatório mensal — março de 2026", new DateOnly(2026, 3, 1), ["Março", "Texto simples.\nSegunda linha.", "• item um\n• item dois"])],
        new FotosConsolidadas(
            [
                new GrupoFotosConsolidado(
                    "Mensal: março de 2026", "Fotos de março",
                    [
                        new FotoConsolidada("Concretagem", new DateOnly(2026, 3, 2), FotoSituacao.Incluida, Png1x1),
                        new FotoConsolidada("Imagem corrompida", null, FotoSituacao.Incluida, [1, 2, 3, 4, 5]),
                        new FotoConsolidada("Falhou no R2", null, FotoSituacao.Indisponivel, null),
                        new FotoConsolidada(null, null, FotoSituacao.NaoIncluida, null)
                    ]),
                new GrupoFotosConsolidado("Etapa: Fundação", "Sem fotos", [])
            ],
            3,
            1),
        [new DocumentoConsolidado("Projeto estrutural.pdf", "Estrutural", "Fundação", new DateOnly(2026, 2, 10))],
        new RdoConsolidado(
            [
                new RdoDiaConsolidado(
                    new DateOnly(2026, 10, 15), "sol", "chuva forte", "parcial",
                    [new RdoEquipeConsolidada("Pedreiro", 4), new RdoEquipeConsolidada("Servente", 2)], 6,
                    "Concretagem da laje")
            ],
            450,
            true));

    [Fact]
    public void Gera_pdf_valido_para_obra_sem_nenhum_registro()
    {
        var bytes = new QuestPdfRelatorioConsolidado().Gerar(ModeloVazio());

        Assert.NotEmpty(bytes);
        Assert.Equal("%PDF-", Encoding.ASCII.GetString(bytes, 0, 5));
    }

    [Fact]
    public void Gera_pdf_valido_com_e_sem_cliente_na_capa()
    {
        var semCliente = ModeloVazio();
        var comCliente = semCliente with { Capa = semCliente.Capa with { NomeCliente = "João e Maria Silva — Construções Ltda" } };

        var bytesSem = new QuestPdfRelatorioConsolidado().Gerar(semCliente);
        var bytesCom = new QuestPdfRelatorioConsolidado().Gerar(comCliente);

        Assert.Equal("%PDF-", Encoding.ASCII.GetString(bytesSem, 0, 5));
        Assert.Equal("%PDF-", Encoding.ASCII.GetString(bytesCom, 0, 5));
    }

    [Fact]
    public void Gera_pdf_valido_com_todas_as_secoes_acentos_e_fotos_boas_ruins_e_ausentes()
    {
        var bytes = new QuestPdfRelatorioConsolidado().Gerar(ModeloCompleto());

        Assert.True(bytes.Length > 2000, $"PDF pequeno demais: {bytes.Length} bytes");
        Assert.Equal("%PDF-", Encoding.ASCII.GetString(bytes, 0, 5));
    }

    [Fact]
    public void Geracao_cancelada_antes_de_comecar_lanca_OperationCanceledException()
    {
        using var cancelamento = new CancellationTokenSource();
        cancelamento.Cancel();

        Assert.Throws<OperationCanceledException>(() => new QuestPdfRelatorioConsolidado().Gerar(ModeloVazio(), cancelamento.Token));
    }
}
