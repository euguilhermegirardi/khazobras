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
        Assert.True(ImagemDimensoes.DentroDoLimite(bytes), formato);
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
    public void Limite_de_area_40_megapixels_na_fronteira()
    {
        Assert.Equal(40_000_000, RelatorioConsolidadoLimites.MaxPixelsFoto);
        Assert.True(ImagemDimensoes.DentroDoLimite(8_000, 5_000)); // exatamente 40 MP
        Assert.False(ImagemDimensoes.DentroDoLimite(8_000, 5_001));
        Assert.True(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(8_000, 5_000)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Png(8_000, 5_001)));
        Assert.True(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.WebpVp8X(8_000, 5_000)));
        Assert.False(ImagemDimensoes.DentroDoLimite(ImagensDeTeste.Jpeg(8_001, 5_000)));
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
