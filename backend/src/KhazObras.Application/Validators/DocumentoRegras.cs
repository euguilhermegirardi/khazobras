using System.Text.RegularExpressions;

namespace KhazObras.Application.Validators;

/// <summary>
/// Regras compartilhadas de texto e de CNPJ/CPF (Empresa, Fornecedores). So formato plausivel: 11 (CPF) ou 14 (CNPJ)
/// digitos, com ou sem pontuacao; o digito verificador NAO e conferido (decisao: evitar recusar documento valido por
/// regra mal implementada; a tela e interna).
/// </summary>
public static class DocumentoRegras
{
    // Espaco LITERAL (nao \s): \n, \r e \t nao podem ser engolidos como pontuacao; \z (nao $) para que um \n final
    // tambem nao passe como "so digitos".
    private static readonly Regex Pontuacao = new(@"[.\-/ ]", RegexOptions.Compiled | RegexOptions.CultureInvariant);
    private static readonly Regex ApenasDigitos = new(@"^[0-9]+\z", RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public static bool SemControle(string? valor) => valor is null || !valor.Any(char.IsControl);

    /// <summary>
    /// Sem caractere de controle nem de direcao do texto (U+200E, U+200F, U+061C, U+202A a U+202E, U+2066 a U+2069), que
    /// disfarcam conteudo (mesma lista do <c>TextoSeguro</c>). Acentos e Unicode normal passam.
    /// </summary>
    public static bool SemControleNemBidi(string? valor) =>
        valor is null || !valor.Any(c => char.IsControl(c) || EhDirecional(c));

    private static bool EhDirecional(char c) =>
        c is >= '\u202A' and <= '\u202E'
        or >= '\u2066' and <= '\u2069'
        or '\u200E' or '\u200F' or '\u061C';

    /// <summary>Vazio e aceito (campo opcional). Informado: 11 ou 14 digitos, com ou sem <c>. - /</c> e espacos.</summary>
    public static bool CnpjOuCpfPlausivel(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor))
        {
            return true; // opcional
        }

        var digitos = Pontuacao.Replace(valor, string.Empty);
        return ApenasDigitos.IsMatch(digitos) && (digitos.Length == 11 || digitos.Length == 14);
    }

    /// <summary>So os digitos de um documento ja validado (usado para comparar duplicidade).</summary>
    public static string SomenteDigitos(string valor) => Pontuacao.Replace(valor, string.Empty);
}
