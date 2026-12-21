using KhazObras.Application.Relatorios;

namespace KhazObras.Application.Abstractions;

/// <summary>
/// Porta do gerador do PDF consolidado final da obra (SPEC secao 7). A implementacao (QuestPDF) mora na Infrastructure; a
/// Application so conhece esta interface e o <see cref="RelatorioConsolidadoModelo"/>, que nao alcanca nenhum tipo de custo
/// real, margem ou lancamento interno (garantido por teste de reflexao).
/// </summary>
public interface IRelatorioConsolidadoPdf
{
    /// <summary>
    /// Compoe o PDF em memoria e devolve os bytes (comecam com <c>%PDF-</c>). Sincrono e pesado em CPU: o chamador roda fora do
    /// thread da requisicao. O token e conferido entre as secoes; o QuestPDF nao interrompe uma pagina no meio.
    /// </summary>
    byte[] Gerar(RelatorioConsolidadoModelo modelo, CancellationToken cancellationToken = default);
}
