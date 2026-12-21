using System.Globalization;

namespace KhazObras.Application.Relatorios;

/// <summary>
/// Formatacao pt-BR FIXA do PDF (nunca a cultura do servidor). Feita a mao sobre a cultura invariante, de proposito: nao depende
/// do ICU instalado na imagem (modo invariante de globalizacao tambem funcionaria).
/// </summary>
public static class FormatoPtBr
{
    private static readonly string[] Meses =
    [
        "janeiro", "fevereiro", "março", "abril", "maio", "junho",
        "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"
    ];

    /// <summary>"R$ 1.234,56"; negativo: "-R$ 1.234,56". Arredonda para 2 casas (meio para longe do zero).</summary>
    public static string Moeda(decimal valor)
    {
        var arredondado = Math.Round(valor, 2, MidpointRounding.AwayFromZero);
        var texto = TrocarSeparadores(Math.Abs(arredondado).ToString("N2", CultureInfo.InvariantCulture));
        return (arredondado < 0 ? "-R$ " : "R$ ") + texto;
    }

    /// <summary>"dd/MM/yyyy".</summary>
    public static string Data(DateOnly data) => data.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);

    /// <summary>Data ou "—" quando ausente.</summary>
    public static string Data(DateOnly? data) => data is { } d ? Data(d) : "—";

    /// <summary>"45,5%" (uma casa).</summary>
    public static string Percentual(decimal valor) =>
        Math.Round(valor, 1, MidpointRounding.AwayFromZero).ToString("0.0", CultureInfo.InvariantCulture).Replace('.', ',') + "%";

    /// <summary>Quantidade sem zeros a direita: "12", "1,5".</summary>
    public static string Quantidade(decimal valor) =>
        Math.Round(valor, 3, MidpointRounding.AwayFromZero).ToString("0.###", CultureInfo.InvariantCulture).Replace('.', ',');

    /// <summary>"março de 2026".</summary>
    public static string MesAno(DateOnly data) =>
        string.Create(CultureInfo.InvariantCulture, $"{Meses[data.Month - 1]} de {data.Year}");

    // 1,234.56 -> 1.234,56 sem passar por um caractere intermediario ambiguo.
    private static string TrocarSeparadores(string texto)
    {
        var chars = texto.ToCharArray();
        for (var i = 0; i < chars.Length; i++)
        {
            chars[i] = chars[i] switch
            {
                ',' => '.',
                '.' => ',',
                var c => c
            };
        }

        return new string(chars);
    }
}
