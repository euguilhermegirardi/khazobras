using System.Text;

namespace KhazObras.Application.Relatorios;

/// <summary>
/// Limpeza de texto livre antes de entrar no PDF e no nome de arquivo: tira caracteres de controle (menos quebra de linha), os de
/// direcao do texto (U+202A a U+202E, U+2066 a U+2069, U+200E, U+200F, U+061C), que disfarcam conteudo, e normaliza quebras de linha.
/// </summary>
public static class TextoSeguro
{
    /// <summary>Texto limpo; null vira vazio. Mantem "\n"; "\r\n" e "\r" viram "\n"; tabulacao vira espaco.</summary>
    public static string Limpar(string? texto)
    {
        if (string.IsNullOrEmpty(texto))
        {
            return string.Empty;
        }

        var sb = new StringBuilder(texto.Length);
        for (var i = 0; i < texto.Length; i++)
        {
            var c = texto[i];
            if (c == '\r')
            {
                sb.Append('\n');
                if (i + 1 < texto.Length && texto[i + 1] == '\n')
                {
                    i++;
                }

                continue;
            }

            if (c == '\t')
            {
                sb.Append(' ');
                continue;
            }

            if (c == '\n')
            {
                sb.Append(c);
                continue;
            }

            if (char.IsControl(c) || EhDirecional(c))
            {
                continue;
            }

            sb.Append(c);
        }

        return sb.ToString();
    }

    /// <summary>Limpa e apara; vazio vira null.</summary>
    public static string? LimparOpcional(string? texto)
    {
        var limpo = Limpar(texto).Trim();
        return limpo.Length == 0 ? null : limpo;
    }

    /// <summary>Limpa, apara e troca quebras de linha por espaco (nomes, legendas de uma linha).</summary>
    public static string LimparLinha(string? texto) =>
        Limpar(texto).Replace('\n', ' ').Trim();

    private static bool EhDirecional(char c) =>
        c is >= '\u202A' and <= '\u202E'
        or >= '\u2066' and <= '\u2069'
        or '\u200E' or '\u200F' or '\u061C';
}
