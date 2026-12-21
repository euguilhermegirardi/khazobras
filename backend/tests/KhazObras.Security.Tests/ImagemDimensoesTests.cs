using KhazObras.Application.Relatorios;
using KhazObras.Security.Tests.Fakes;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>Leitura de dimensoes so pelo cabecalho (sem biblioteca nativa) e limite anti decompression bomb do PDF consolidado.</summary>
public class ImagemDimensoesTests
{
    public static TheoryData<string, byte[]> Formatos => new()
    {
        { "png", ImagensDeTeste.Png(1234, 567) },
        { "gif", ImagensDeTeste.Gif(1234, 567) },
        { "jpeg", ImagensDeTeste.Jpeg(1234, 567) },
        { "webp vp8x", ImagensDeTeste.WebpVp8X(1234, 567) },
        { "webp vp8l", ImagensDeTeste.WebpVp8L(1234, 567) },
        { "webp vp8", ImagensDeTeste.WebpVp8(1234, 567) },
    };

    [Theory]
    [MemberData(nameof(Formatos))]
    public void Le_largura_e_altura_do_cabecalho(string formato, byte[] bytes)
    {
        Assert.True(ImagemDimensoes.TryLer(bytes, out var largura, out var altura), formato);
        Assert.Equal(1234, largura);
        Assert.Equal(567, altura);
        Assert.Equal(formato != "gif", ImagemDimensoes.DentroDoLimite(bytes)); // GIF nunca entra no PDF
    }

    [Fact]
    public void Gif_e_sempre_recusado_pelos_magic_bytes_mesmo_pequeno_ou_com_tela_1x1()
    {
        Assert.True(ImagemDimensoes.EhGif(ImagensDeTeste.Gif(10, 10)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Gif(10, 10)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Gif(1, 1)));
        var bomba = ImagensDeTeste.GifQuadroGigante(1, 30_000);
        Assert.True(ImagemDimensoes.TryLer(bomba, out var l, out var a)); // a tela logica engana: 1x1
        Assert.Equal((1, 1), (l, a));
        Assert.False(ImagemDimensoes.DentroDoLimite(bomba));
        Assert.False(ImagemDimensoes.DentroDoLimite("GIF87a\x01\x00\x01\x00"u8));
        Assert.False(ImagemDimensoes.EhGif(ImagensDeTeste.Png(10, 10)));
    }

    [Fact]
    public void Lixo_aleatorio_com_seed_fixa_e_prefixos_de_formato_nunca_lanca()
    {
        var prefixos = new[]
        {
            Array.Empty<byte>(),
            ImagensDeTeste.Png(100, 100)[..12],
            ImagensDeTeste.Gif(100, 100)[..6],
            ImagensDeTeste.Jpeg(100, 100)[..6],
            ImagensDeTeste.WebpVp8X(100, 100)[..16],
            ImagensDeTeste.WebpVp8L(100, 100)[..16],
            ImagensDeTeste.WebpVp8(100, 100)[..16],
            new byte[] { 0xFF, 0xD8, 0xFF },
        };
        var rnd = new Random(20261221);
        var tamanhos = new[] { 0, 1, 2, 3, 7, 11, 12, 13, 16, 20, 24, 25, 29, 30, 31, 40, 63, 64, 1024 };
        for (var n = 0; n < 600; n++)
        {
            var prefixo = prefixos[n % prefixos.Length];
            var total = Math.Max(tamanhos[rnd.Next(tamanhos.Length)], prefixo.Length);
            var buf = new byte[total];
            rnd.NextBytes(buf);
            prefixo.CopyTo(buf, 0);

            var ex = Record.Exception(() =>
            {
                ImagemDimensoes.TryLer(buf, out _, out _);
                ImagemDimensoes.DentroDoLimite(buf);
            });
            Assert.Null(ex);
        }
    }

    // ---------- JPEG: casos de borda ----------

    private static byte[] JpegBruto(params byte[] corpoAposSoi)
    {
        var r = new byte[corpoAposSoi.Length + 2];
        r[0] = 0xFF;
        r[1] = 0xD8;
        corpoAposSoi.CopyTo(r, 2);
        return r;
    }

    private static byte[] Sof(byte marcador, int largura, int altura) =>
        [0xFF, marcador, 0x00, 0x11, 0x08, (byte)(altura >> 8), (byte)altura, (byte)(largura >> 8), (byte)largura, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];

    [Fact]
    public void Jpeg_progressivo_SOF2_e_lido()
    {
        var j = JpegBruto(Sof(0xC2, 3000, 2000));
        Assert.True(ImagemDimensoes.TryLer(j, out var l, out var a));
        Assert.Equal((3000, 2000), (l, a));
        Assert.True(ImagemDimensoes.DentroDoLimite(j));
    }

    [Fact]
    public void Jpeg_com_APP1_exif_antes_do_SOF_e_lido()
    {
        var exif = new byte[] { 0xFF, 0xE1, 0x00, 0x0A, (byte)'E', (byte)'x', (byte)'i', (byte)'f', 0, 0, 1, 2 }; // tamanho 10 = 2 + 8
        var j = JpegBruto([.. exif, .. Sof(0xC0, 4032, 3024)]);
        Assert.True(ImagemDimensoes.TryLer(j, out var l, out var a));
        Assert.Equal((4032, 3024), (l, a));
    }

    [Fact]
    public void Jpeg_com_bytes_de_preenchimento_FF_FF_e_lido()
    {
        var j = JpegBruto([0xFF, 0xFF, 0xFF, .. Sof(0xC0, 800, 600)]);
        Assert.True(ImagemDimensoes.TryLer(j, out var l, out var a));
        Assert.Equal((800, 600), (l, a));
    }

    [Fact]
    public void Jpeg_com_segmento_de_tamanho_menor_que_2_e_ilegivel()
    {
        var j = JpegBruto([0xFF, 0xE0, 0x00, 0x01, 0, 0, 0, 0, 0, 0, .. Sof(0xC0, 800, 600)]);
        Assert.False(ImagemDimensoes.TryLer(j, out _, out _));
        Assert.False(ImagemDimensoes.DentroDoLimite(j));
    }

    [Fact]
    public void Jpeg_com_altura_zero_e_recusado()
    {
        var j = JpegBruto(Sof(0xC0, 800, 0));
        Assert.False(ImagemDimensoes.TryLer(j, out _, out _));
        Assert.False(ImagemDimensoes.DentroDoLimite(j));
    }

    [Fact]
    public void Jpeg_com_tamanho_de_segmento_apontando_para_fora_do_buffer_e_ilegivel()
    {
        var j = JpegBruto(0xFF, 0xE1, 0xFF, 0xF0, 1, 2, 3, 4, 5, 6);
        Assert.False(ImagemDimensoes.TryLer(j, out _, out _));
        var parcial = JpegBruto(Sof(0xC0, 800, 600))[..10]; // SOF cortado antes da largura
        Assert.False(ImagemDimensoes.TryLer(parcial, out _, out _));
    }

    [Fact]
    public void Jpeg_com_DHT_C4_nao_e_confundido_com_SOF()
    {
        var dht = new byte[] { 0xFF, 0xC4, 0x00, 0x04, 0, 0 };
        var j = JpegBruto([.. dht, .. Sof(0xC0, 640, 480)]);
        Assert.True(ImagemDimensoes.TryLer(j, out var l, out var a));
        Assert.Equal((640, 480), (l, a));
    }

    [Theory]
    [MemberData(nameof(Formatos))]
    public void Cabecalho_truncado_em_qualquer_formato_nao_le_nem_lanca(string formato, byte[] bytes)
    {
        for (var tamanho = 0; tamanho < bytes.Length; tamanho++)
        {
            var parcial = bytes.AsSpan(0, tamanho);
            if (ImagemDimensoes.TryLer(parcial, out var l, out var a))
            {
                // se leu, tem de ser o valor certo (nunca lixo)
                Assert.Equal((1234, 567), (l, a));
            }
            else
            {
                Assert.False(ImagemDimensoes.DentroDoLimite(parcial), formato);
            }
        }
    }

    [Fact]
    public void Lixo_vazio_e_formato_desconhecido_nao_sao_legiveis()
    {
        Assert.False(ImagemDimensoes.TryLer([], out _, out _));
        Assert.False(ImagemDimensoes.TryLer(new byte[] { 1, 2, 3, 4 }, out _, out _));
        Assert.False(ImagemDimensoes.TryLer(new byte[64], out _, out _));
        Assert.False(ImagemDimensoes.DentroDoLimite(new byte[64]));
        Assert.False(ImagemDimensoes.DentroDoLimite("%PDF-1.7 ...................."u8));
    }

    [Fact]
    public void Dimensao_zero_ou_png_com_bit_alto_e_invalida()
    {
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(0, 100)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(100, 0)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(int.MaxValue, int.MaxValue)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Gif(0, 10)));
    }

    [Fact]
    public void Limite_de_lado_10000_px_na_fronteira()
    {
        Assert.Equal(10_000, RelatorioConsolidadoLimites.MaxLadoFotoPx);
        Assert.True(ImagemDimensoes.DentroDoLimite(10_000, 1));
        Assert.True(ImagemDimensoes.DentroDoLimite(1, 10_000));
        Assert.False(ImagemDimensoes.DentroDoLimite(10_001, 1));
        Assert.False(ImagemDimensoes.DentroDoLimite(1, 10_001));
        Assert.True(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(10_000, 1)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(10_001, 1)));
    }

    [Fact]
    public void Limite_de_area_25_megapixels_na_fronteira()
    {
        Assert.Equal(25_000_000, RelatorioConsolidadoLimites.MaxPixelsFoto);
        Assert.True(ImagemDimensoes.DentroDoLimite(6_000, 4_000)); // camera de 24 MP
        Assert.True(ImagemDimensoes.DentroDoLimite(5_000, 5_000)); // exatamente 25 MP
        Assert.False(ImagemDimensoes.DentroDoLimite(5_000, 5_001)); // 25.005.000
        Assert.True(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(6_000, 4_000)));
        Assert.True(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(5_000, 5_000)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(5_000, 5_001)));
        Assert.True(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.WebpVp8X(5_000, 5_000)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.WebpVp8X(5_000, 5_001)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Jpeg(5_001, 5_000)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(8_000, 5_000))); // 40 MP: antigo limite
    }

    [Fact]
    public void Decompression_bomb_de_poucos_bytes_e_recusada_em_todos_os_formatos()
    {
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(20_000, 20_000)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Jpeg(20_000, 20_000)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Gif(60_000, 60_000)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.WebpVp8X(20_000, 20_000)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.WebpVp8L(16_384, 16_384)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.WebpVp8(16_383, 16_383)));
    }

    [Fact]
    public void Imagem_normal_de_camera_passa()
    {
        Assert.True(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Jpeg(4_032, 3_024, 3_000_000)));
        Assert.True(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(1, 1)));
    }
}
