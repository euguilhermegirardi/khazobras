using System.Text;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Cabecalhos minimos de imagem (so o necessario para declarar largura e altura), com preenchimento opcional ate um tamanho em bytes.
/// Nao sao imagens decodificaveis: servem para testar o limite de dimensoes sem biblioteca nativa.
/// </summary>
public static class ImagensDeTeste
{
    public static byte[] Png(int largura, int altura, int tamanhoTotal = 0)
    {
        var b = new List<byte> { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13 };
        b.AddRange(Encoding.ASCII.GetBytes("IHDR"));
        Be32(b, largura);
        Be32(b, altura);
        b.AddRange(new byte[] { 8, 2, 0, 0, 0 });
        return Preencher(b, tamanhoTotal);
    }

    public static byte[] Gif(int largura, int altura, int tamanhoTotal = 0)
    {
        var b = new List<byte>(Encoding.ASCII.GetBytes("GIF89a"));
        Le16(b, largura);
        Le16(b, altura);
        b.AddRange(new byte[] { 0, 0, 0 });
        return Preencher(b, tamanhoTotal);
    }

    /// <summary>GIF com tela logica pequena e primeiro quadro (Image Descriptor 0x2C) gigante: a tela nao limita o bitmap.</summary>
    public static byte[] GifQuadroGigante(int telaLado, int quadroLado)
    {
        var b = new List<byte>(Encoding.ASCII.GetBytes("GIF89a"));
        Le16(b, telaLado);
        Le16(b, telaLado);
        b.AddRange(new byte[] { 0, 0, 0 }); // sem tabela de cores global
        b.Add(0x2C);
        Le16(b, 0);
        Le16(b, 0);
        Le16(b, quadroLado);
        Le16(b, quadroLado);
        b.Add(0);
        b.AddRange(new byte[] { 2, 2, 0x44, 0x01, 0, 0x3B });
        return b.ToArray();
    }

    public static byte[] Jpeg(int largura, int altura, int tamanhoTotal = 0)
    {
        var b = new List<byte> { 0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10 };
        b.AddRange(Encoding.ASCII.GetBytes("JFIF"));
        b.AddRange(new byte[] { 0, 1, 1, 0, 0, 1, 0, 1, 0, 0 }); // completa o segmento APP0 (tamanho 16)
        b.AddRange(new byte[] { 0xFF, 0xC0, 0x00, 0x11, 0x08 });
        Be16(b, altura);
        Be16(b, largura);
        b.AddRange(new byte[] { 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1 });
        return Preencher(b, tamanhoTotal);
    }

    public static byte[] WebpVp8X(int largura, int altura, int tamanhoTotal = 0)
    {
        var b = CabecalhoWebp("VP8X", 10);
        b.AddRange(new byte[] { 0, 0, 0, 0 });
        Le24(b, largura - 1);
        Le24(b, altura - 1);
        return Preencher(b, tamanhoTotal);
    }

    public static byte[] WebpVp8L(int largura, int altura, int tamanhoTotal = 0)
    {
        var b = CabecalhoWebp("VP8L", 5);
        b.Add(0x2F);
        var bits = (uint)(largura - 1) | ((uint)(altura - 1) << 14);
        b.AddRange(BitConverter.GetBytes(bits));
        return Preencher(b, tamanhoTotal);
    }

    public static byte[] WebpVp8(int largura, int altura, int tamanhoTotal = 0)
    {
        var b = CabecalhoWebp("VP8 ", 10);
        b.AddRange(new byte[] { 0x10, 0, 0, 0x9D, 0x01, 0x2A });
        Le16(b, largura);
        Le16(b, altura);
        return Preencher(b, tamanhoTotal);
    }

    private static List<byte> CabecalhoWebp(string chunk, int tamanhoChunk)
    {
        var b = new List<byte>(Encoding.ASCII.GetBytes("RIFF"));
        b.AddRange(new byte[] { 0, 0, 0, 0 });
        b.AddRange(Encoding.ASCII.GetBytes("WEBP"));
        b.AddRange(Encoding.ASCII.GetBytes(chunk));
        b.AddRange(BitConverter.GetBytes(tamanhoChunk));
        return b;
    }

    private static byte[] Preencher(List<byte> b, int tamanhoTotal)
    {
        var r = b.ToArray();
        if (tamanhoTotal <= r.Length) return r;
        Array.Resize(ref r, tamanhoTotal);
        return r;
    }

    private static void Be32(List<byte> b, int v) =>
        b.AddRange(new[] { (byte)(v >> 24), (byte)(v >> 16), (byte)(v >> 8), (byte)v });

    private static void Be16(List<byte> b, int v) => b.AddRange(new[] { (byte)(v >> 8), (byte)v });

    private static void Le16(List<byte> b, int v) => b.AddRange(new[] { (byte)v, (byte)(v >> 8) });

    private static void Le24(List<byte> b, int v) => b.AddRange(new[] { (byte)v, (byte)(v >> 8), (byte)(v >> 16) });
}
