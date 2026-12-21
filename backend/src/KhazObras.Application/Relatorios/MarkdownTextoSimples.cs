using System.Text.RegularExpressions;

namespace KhazObras.Application.Relatorios;

/// <summary>
/// Converte o conteudo (Markdown) do relatorio mensal em texto simples para o PDF, preservando paragrafos e listas. NAO renderiza
/// HTML: etiquetas sao descartadas e o texto entre elas e mantido. Cobre o essencial (titulos, negrito, italico, codigo, links,
/// imagens, listas, citacoes, linhas horizontais, cercas de codigo); tabelas e HTML aninhado saem como texto cru.
/// </summary>
public static class MarkdownTextoSimples
{
    // Tempo maximo por regex: o conteudo tem ate 20.000 caracteres, mas o limite protege contra entradas patologicas.
    private static readonly TimeSpan Limite = TimeSpan.FromMilliseconds(500);

    private static Regex Criar(string padrao) => new(padrao, RegexOptions.CultureInvariant, Limite);

    private static readonly Regex Titulo = Criar(@"^#{1,6}\s+(.*?)\s*#*\s*$");
    private static readonly Regex LinhaHorizontal = Criar(@"^([-*_])(\s*\1){2,}\s*$");
    private static readonly Regex Marcador = Criar(@"^[-*+]\s+(.*)$");
    private static readonly Regex Numerado = Criar(@"^(\d{1,9})[.)]\s+(.*)$");
    private static readonly Regex Imagem = Criar(@"!\[([^\]]*)\]\([^)]*\)");
    private static readonly Regex Link = Criar(@"\[([^\]]+)\]\(([^)\s]+)[^)]*\)");
    private static readonly Regex Codigo = Criar(@"`([^`]*)`");
    private static readonly Regex Comentario = Criar(@"<!--.*?-->");
    private static readonly Regex Etiqueta = Criar(@"</?[A-Za-z][^>]*>");
    private static readonly Regex Negrito = Criar(@"(\*\*|__)(?=\S)(.+?)(?<=\S)\1");
    private static readonly Regex ItalicoAsterisco = Criar(@"\*(?=\S)(.+?)(?<=\S)\*");
    private static readonly Regex ItalicoSublinhado = Criar(@"(?<![A-Za-z0-9_])_(?=\S)(.+?)(?<=\S)_(?![A-Za-z0-9_])");
    private static readonly Regex Riscado = Criar(@"~~(?=\S)(.+?)(?<=\S)~~");
    private static readonly Regex Escape = Criar(@"\\([\\`*_{}\[\]()#+\-.!>~|])");

    /// <summary>Blocos de texto (separados por linha em branco); dentro de um bloco, uma linha por item ou linha original.</summary>
    public static IReadOnlyList<string> Converter(string? markdown)
    {
        var texto = TextoSeguro.Limpar(markdown);
        var blocos = new List<string>();
        var atual = new List<string>();
        var emCodigo = false;

        void Fechar()
        {
            if (atual.Count > 0)
            {
                blocos.Add(string.Join("\n", atual));
                atual.Clear();
            }
        }

        foreach (var bruta in texto.Split('\n'))
        {
            var linha = bruta.Trim();

            if (linha.StartsWith("```", StringComparison.Ordinal) || linha.StartsWith("~~~", StringComparison.Ordinal))
            {
                emCodigo = !emCodigo;
                Fechar();
                continue;
            }

            if (emCodigo)
            {
                // Dentro da cerca, o texto fica como esta (sem interpretar Markdown).
                if (linha.Length > 0)
                {
                    atual.Add(linha);
                }

                continue;
            }

            if (linha.Length == 0 || Corresponde(LinhaHorizontal, linha))
            {
                Fechar();
                continue;
            }

            var titulo = Executar(() => Titulo.Match(linha));
            if (titulo is { Success: true })
            {
                Fechar();
                var textoTitulo = Inline(titulo.Groups[1].Value);
                if (textoTitulo.Length > 0)
                {
                    blocos.Add(textoTitulo);
                }

                continue;
            }

            var convertida = ConverterLinha(linha);
            if (convertida.Length > 0)
            {
                atual.Add(convertida);
            }
        }

        Fechar();
        return blocos;
    }

    private static string ConverterLinha(string linha)
    {
        // Citacao: tira os ">" iniciais.
        while (linha.StartsWith('>'))
        {
            linha = linha[1..].TrimStart();
        }

        if (linha.Length == 0)
        {
            return string.Empty;
        }

        var marcador = Executar(() => Marcador.Match(linha));
        if (marcador is { Success: true })
        {
            return "• " + Inline(marcador.Groups[1].Value);
        }

        var numerado = Executar(() => Numerado.Match(linha));
        if (numerado is { Success: true })
        {
            return numerado.Groups[1].Value + ". " + Inline(numerado.Groups[2].Value);
        }

        return Inline(linha);
    }

    // Aplica as trocas em ordem; se alguma regex estourar o tempo, devolve a linha so com o texto limpo (sem Markdown interpretado).
    private static string Inline(string linha)
    {
        try
        {
            var t = Imagem.Replace(linha, "$1");
            t = Link.Replace(t, "$1 ($2)");
            t = Codigo.Replace(t, "$1");
            t = Comentario.Replace(t, string.Empty);
            t = Etiqueta.Replace(t, string.Empty);
            t = Negrito.Replace(t, "$2");
            t = ItalicoAsterisco.Replace(t, "$1");
            t = ItalicoSublinhado.Replace(t, "$1");
            t = Riscado.Replace(t, "$1");
            t = Escape.Replace(t, "$1");
            return t.Trim();
        }
        catch (RegexMatchTimeoutException)
        {
            return linha.Trim();
        }
    }

    private static bool Corresponde(Regex regex, string texto)
    {
        try
        {
            return regex.IsMatch(texto);
        }
        catch (RegexMatchTimeoutException)
        {
            return false;
        }
    }

    private static Match? Executar(Func<Match> busca)
    {
        try
        {
            return busca();
        }
        catch (RegexMatchTimeoutException)
        {
            return null;
        }
    }
}
