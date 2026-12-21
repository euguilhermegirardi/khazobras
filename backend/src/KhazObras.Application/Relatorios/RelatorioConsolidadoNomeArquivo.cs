using System.Globalization;
using System.Text;

namespace KhazObras.Application.Relatorios;

/// <summary>
/// Nome do arquivo do PDF: <c>relatorio-consolidado-&lt;slug&gt;-&lt;yyyy-MM-dd&gt;.pdf</c>. O slug so tem <c>[a-z0-9-]</c> (sem acento, sem
/// aspas, barras, quebras de linha nem caracteres Unicode de direcao) e no maximo 60 caracteres. O nome bruto da obra NUNCA vai ao cabecalho.
/// </summary>
public static class RelatorioConsolidadoNomeArquivo
{
    public const int MaxSlug = 60;
    private const string Prefixo = "relatorio-consolidado-";

    public static string Montar(string? nomeObra, DateOnly data) =>
        $"{Prefixo}{Slug(nomeObra)}-{data.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}.pdf";

    public static string Slug(string? nome)
    {
        var sb = new StringBuilder();
        foreach (var original in (nome ?? string.Empty).ToLowerInvariant())
        {
            var c = SemAcento(original);
            if (c is >= 'a' and <= 'z' or >= '0' and <= '9')
            {
                sb.Append(c);
            }
            else if (sb.Length > 0 && sb[^1] != '-')
            {
                sb.Append('-'); // qualquer outro caractere (espaco, barra, aspas, controle, Unicode) vira um unico hifen
            }
        }

        var slug = sb.ToString().Trim('-');
        if (slug.Length > MaxSlug)
        {
            slug = slug[..MaxSlug].Trim('-');
        }

        return slug.Length == 0 ? "obra" : slug;
    }

    // Tabela do portugues (e do espanhol/frances mais comuns); nao depende de ICU nem de string.Normalize.
    private static char SemAcento(char c) => c switch
    {
        'á' or 'à' or 'â' or 'ã' or 'ä' or 'å' => 'a',
        'ç' => 'c',
        'é' or 'è' or 'ê' or 'ë' => 'e',
        'í' or 'ì' or 'î' or 'ï' => 'i',
        'ñ' => 'n',
        'ó' or 'ò' or 'ô' or 'õ' or 'ö' => 'o',
        'ú' or 'ù' or 'û' or 'ü' => 'u',
        'ý' or 'ÿ' => 'y',
        _ => c
    };
}
