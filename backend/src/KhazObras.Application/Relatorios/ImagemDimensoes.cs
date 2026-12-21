namespace KhazObras.Application.Relatorios;

/// <summary>
/// Le so o cabecalho de uma imagem (PNG, JPEG, GIF, WebP) para obter largura e altura, SEM decodificar pixels e sem
/// biblioteca nativa. Serve para recusar "decompression bombs" (poucos bytes comprimidos, centenas de megapixels)
/// antes de entregar a imagem ao QuestPDF/SkiaSharp. Cabecalho truncado, corrompido ou formato desconhecido = falso.
/// </summary>
public static class ImagemDimensoes
{
    public static bool TryLer(ReadOnlySpan<byte> d, out int largura, out int altura)
    {
        largura = 0;
        altura = 0;
        try
        {
            if (EhPng(d)) return LerPng(d, out largura, out altura);
            if (EhGif(d)) return LerGif(d, out largura, out altura);
            if (d.Length >= 3 && d[0] == 0xFF && d[1] == 0xD8 && d[2] == 0xFF) return LerJpeg(d, out largura, out altura);
            if (EhWebp(d)) return LerWebp(d, out largura, out altura);
        }
        catch (Exception ex) when (ex is IndexOutOfRangeException or ArgumentOutOfRangeException)
        {
            // defesa extra: qualquer leitura fora do limite = cabecalho invalido
        }

        largura = 0;
        altura = 0;
        return false;
    }

    /// <summary>
    /// A imagem pode ser embutida no PDF? GIF NUNCA (decisao do dono): a tela logica do GIF nao limita o tamanho do primeiro quadro
    /// (Image Descriptor), e os decodificadores podem alargar o bitmap ate ele. Os demais formatos: dimensoes legiveis, positivas e
    /// dentro de <see cref="RelatorioConsolidadoLimites"/> (lado e area).
    /// </summary>
    public static bool DentroDoLimite(ReadOnlySpan<byte> d) =>
        !EhGif(d) && TryLer(d, out var l, out var a) && DentroDoLimite(l, a);

    public static bool DentroDoLimite(int largura, int altura) =>
        largura > 0
        && altura > 0
        && largura <= RelatorioConsolidadoLimites.MaxLadoFotoPx
        && altura <= RelatorioConsolidadoLimites.MaxLadoFotoPx
        && (long)largura * altura <= RelatorioConsolidadoLimites.MaxPixelsFoto;

    private static bool EhPng(ReadOnlySpan<byte> d) =>
        d.Length >= 8 && d[0] == 0x89 && d[1] == 0x50 && d[2] == 0x4E && d[3] == 0x47
        && d[4] == 0x0D && d[5] == 0x0A && d[6] == 0x1A && d[7] == 0x0A;

    /// <summary>Magic bytes GIF87a / GIF89a.</summary>
    public static bool EhGif(ReadOnlySpan<byte> d) =>
        d.Length >= 6 && d[0] == 'G' && d[1] == 'I' && d[2] == 'F' && d[3] == '8' && (d[4] == '7' || d[4] == '9') && d[5] == 'a';

    private static bool EhWebp(ReadOnlySpan<byte> d) =>
        d.Length >= 12 && d[0] == 'R' && d[1] == 'I' && d[2] == 'F' && d[3] == 'F'
        && d[8] == 'W' && d[9] == 'E' && d[10] == 'B' && d[11] == 'P';

    private static bool Chunk(ReadOnlySpan<byte> d, int pos, string tag) =>
        d.Length >= pos + 4 && d[pos] == tag[0] && d[pos + 1] == tag[1] && d[pos + 2] == tag[2] && d[pos + 3] == tag[3];

    private static int Be32(ReadOnlySpan<byte> d, int p) => (d[p] << 24) | (d[p + 1] << 16) | (d[p + 2] << 8) | d[p + 3];

    private static int Be16(ReadOnlySpan<byte> d, int p) => (d[p] << 8) | d[p + 1];

    private static int Le16(ReadOnlySpan<byte> d, int p) => d[p] | (d[p + 1] << 8);

    private static int Le24(ReadOnlySpan<byte> d, int p) => d[p] | (d[p + 1] << 8) | (d[p + 2] << 16);

    // PNG: assinatura (8) + tamanho (4) + "IHDR" + largura (4, BE) + altura (4, BE).
    private static bool LerPng(ReadOnlySpan<byte> d, out int largura, out int altura)
    {
        largura = 0;
        altura = 0;
        if (d.Length < 24 || !Chunk(d, 12, "IHDR")) return false;
        var l = Be32(d, 16);
        var a = Be32(d, 20);
        if (l <= 0 || a <= 0) return false; // bit alto setado (negativo) = invalido pela especificacao
        largura = l;
        altura = a;
        return true;
    }

    // GIF: "GIF8xa" + largura (2, LE) + altura (2, LE) da tela logica.
    private static bool LerGif(ReadOnlySpan<byte> d, out int largura, out int altura)
    {
        largura = 0;
        altura = 0;
        if (d.Length < 10) return false;
        largura = Le16(d, 6);
        altura = Le16(d, 8);
        return largura > 0 && altura > 0;
    }

    // JPEG: percorre os segmentos ate um marcador SOFn (exceto DHT C4, JPG C8 e DAC CC).
    private static bool LerJpeg(ReadOnlySpan<byte> d, out int largura, out int altura)
    {
        largura = 0;
        altura = 0;
        var i = 2;
        while (i + 3 < d.Length)
        {
            if (d[i] != 0xFF)
            {
                i++;
                continue;
            }

            var marcador = d[i + 1];
            if (marcador == 0xFF)
            {
                i++; // preenchimento
                continue;
            }

            if (marcador == 0x00 || marcador == 0x01 || (marcador >= 0xD0 && marcador <= 0xD8))
            {
                i += 2; // sem tamanho
                continue;
            }

            if (marcador == 0xD9 || marcador == 0xDA) return false; // fim ou inicio dos dados sem ter achado SOF

            var tamanho = Be16(d, i + 2);
            if (tamanho < 2) return false;

            var ehSof = marcador >= 0xC0 && marcador <= 0xCF && marcador != 0xC4 && marcador != 0xC8 && marcador != 0xCC;
            if (ehSof)
            {
                if (i + 9 > d.Length) return false;
                altura = Be16(d, i + 5);
                largura = Be16(d, i + 7);
                return largura > 0 && altura > 0;
            }

            i += 2 + tamanho;
        }

        return false;
    }

    // WebP: "RIFF"+tam+"WEBP" e o primeiro chunk: "VP8 " (lossy), "VP8L" (lossless) ou "VP8X" (estendido).
    private static bool LerWebp(ReadOnlySpan<byte> d, out int largura, out int altura)
    {
        largura = 0;
        altura = 0;
        if (Chunk(d, 12, "VP8X"))
        {
            if (d.Length < 30) return false;
            largura = Le24(d, 24) + 1;
            altura = Le24(d, 27) + 1;
            return true;
        }

        if (Chunk(d, 12, "VP8L"))
        {
            if (d.Length < 25 || d[20] != 0x2F) return false;
            var bits = (uint)(d[21] | (d[22] << 8) | (d[23] << 16) | (d[24] << 24));
            largura = (int)(bits & 0x3FFF) + 1;
            altura = (int)((bits >> 14) & 0x3FFF) + 1;
            return true;
        }

        if (Chunk(d, 12, "VP8 "))
        {
            if (d.Length < 30 || d[23] != 0x9D || d[24] != 0x01 || d[25] != 0x2A) return false;
            largura = Le16(d, 26) & 0x3FFF;
            altura = Le16(d, 28) & 0x3FFF;
            return largura > 0 && altura > 0;
        }

        return false;
    }
}
