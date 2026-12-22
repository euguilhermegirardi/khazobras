using System.Diagnostics;
using System.Globalization;
using System.Text.RegularExpressions;
using KhazObras.Application.Relatorios;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>Formato pt-BR fixo, nome de arquivo seguro, limpeza de texto, Markdown para texto simples e o limitador de geracoes.</summary>
public sealed class RelatorioConsolidadoUtilitariosTests
{
    // ---------- FormatoPtBr ----------

    [Theory]
    [InlineData("1234.56", "R$ 1.234,56")]
    [InlineData("0", "R$ 0,00")]
    [InlineData("-1234.5", "-R$ 1.234,50")]
    [InlineData("1234567.891", "R$ 1.234.567,89")]
    [InlineData("0.005", "R$ 0,01")]
    [InlineData("-0.001", "R$ 0,00")]
    [InlineData("999.999", "R$ 1.000,00")]
    public void Moeda_usa_ponto_nos_milhares_e_virgula_nos_centavos(string entrada, string esperado)
    {
        Assert.Equal(esperado, FormatoPtBr.Moeda(decimal.Parse(entrada, CultureInfo.InvariantCulture)));
    }

    [Fact]
    public void Formato_nao_depende_da_cultura_do_servidor()
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            foreach (var nome in new[] { "de-DE", "en-US", "fr-FR", "pt-PT" })
            {
                CultureInfo cultura;
                try
                {
                    cultura = CultureInfo.GetCultureInfo(nome);
                }
                catch (CultureNotFoundException)
                {
                    continue; // modo invariante de globalizacao: a cultura nao existe, e nao ha o que provar
                }

                CultureInfo.CurrentCulture = cultura;
                Assert.Equal("R$ 1.234,56", FormatoPtBr.Moeda(1234.56m));
                Assert.Equal("05/03/2026", FormatoPtBr.Data(new DateOnly(2026, 3, 5)));
                Assert.Equal("45,6%", FormatoPtBr.Percentual(45.55m));
                Assert.Equal("1,5", FormatoPtBr.Quantidade(1.5m));
                Assert.Equal("março de 2026", FormatoPtBr.MesAno(new DateOnly(2026, 3, 15)));
            }
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    [Fact]
    public void Data_ausente_vira_traco_e_percentual_e_quantidade_seguem_o_padrao()
    {
        Assert.Equal("—", FormatoPtBr.Data((DateOnly?)null));
        Assert.Equal("100,0%", FormatoPtBr.Percentual(100m));
        Assert.Equal("12", FormatoPtBr.Quantidade(12m));
        Assert.Equal("1234,568", FormatoPtBr.Quantidade(1234.5678m));
    }

    // ---------- Nome do arquivo ----------

    [Fact]
    public void Nome_do_arquivo_tira_acentos_e_usa_a_data_de_geracao()
    {
        Assert.Equal(
            "relatorio-consolidado-edificio-sao-joao-2026-10-20.pdf",
            RelatorioConsolidadoNomeArquivo.Montar("Edifício São João", new DateOnly(2026, 10, 20)));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("!!!")]
    [InlineData("日本語")]
    [InlineData("😀")]
    public void Nome_sem_letras_nem_numeros_vira_obra(string? nome)
    {
        Assert.Equal("obra", RelatorioConsolidadoNomeArquivo.Slug(nome));
    }

    [Theory]
    [InlineData("a\r\nb")]
    [InlineData("..\\..\\etc\\passwd")]
    [InlineData("../../x")]
    [InlineData("\"; filename=\"evil.exe")]
    [InlineData("\u202Eexe.pdf")]
    [InlineData("\u2066ocultar\u2069")]
    [InlineData("Obra\0Nula")]
    [InlineData("Ünïcödé çñ ÿ")]
    public void Nome_hostil_so_gera_caracteres_seguros(string nome)
    {
        var arquivo = RelatorioConsolidadoNomeArquivo.Montar(nome, new DateOnly(2026, 10, 20));

        Assert.Matches(new Regex("^relatorio-consolidado-[a-z0-9-]{1,60}-2026-10-20\\.pdf$"), arquivo);
    }

    [Fact]
    public void Slug_tem_no_maximo_60_caracteres_e_nao_termina_em_hifen()
    {
        var longo = RelatorioConsolidadoNomeArquivo.Slug(new string('a', 100));
        Assert.Equal(60, longo.Length);

        var cortado = RelatorioConsolidadoNomeArquivo.Slug(new string('a', 59) + " b");
        Assert.False(cortado.EndsWith('-'));
        Assert.True(cortado.Length <= 60);
    }

    // ---------- TextoSeguro ----------

    [Fact]
    public void Texto_seguro_tira_controle_e_direcao_e_normaliza_quebras()
    {
        Assert.Equal("a\nb\nc defg", TextoSeguro.Limpar("a\r\nb\rc\td\0e\u202Ef\u2066g"));
        Assert.Equal(string.Empty, TextoSeguro.Limpar(null));
        Assert.Null(TextoSeguro.LimparOpcional("  \n "));
        Assert.Equal("a b", TextoSeguro.LimparLinha("a\nb "));
    }

    // ---------- Markdown ----------

    [Fact]
    public void Markdown_vazio_ou_nulo_nao_gera_blocos()
    {
        Assert.Empty(MarkdownTextoSimples.Converter(null));
        Assert.Empty(MarkdownTextoSimples.Converter(string.Empty));
        Assert.Empty(MarkdownTextoSimples.Converter("  \n\n  "));
    }

    [Fact]
    public void Markdown_titulo_e_enfase_viram_texto_simples()
    {
        var blocos = MarkdownTextoSimples.Converter("# Título\n\nParágrafo **negrito** e _itálico_ e `código` e ~~riscado~~.");

        Assert.Equal(new[] { "Título", "Parágrafo negrito e itálico e código e riscado." }, blocos);
    }

    [Fact]
    public void Markdown_preserva_listas_e_paragrafos()
    {
        var blocos = MarkdownTextoSimples.Converter("- um\n- dois\n\n1. primeiro\n2) segundo\n\nlinha 1\nlinha 2");

        Assert.Equal(new[] { "• um\n• dois", "1. primeiro\n2. segundo", "linha 1\nlinha 2" }, blocos);
    }

    [Fact]
    public void Markdown_link_imagem_citacao_e_linha_horizontal()
    {
        Assert.Equal(new[] { "veja o site (https://exemplo.com/x) agora" }, MarkdownTextoSimples.Converter("veja [o site](https://exemplo.com/x) agora"));
        Assert.Equal(new[] { "logo" }, MarkdownTextoSimples.Converter("![logo](http://x/y.png)"));
        Assert.Equal(new[] { "citado" }, MarkdownTextoSimples.Converter("> citado"));
        Assert.Equal(new[] { "a", "b" }, MarkdownTextoSimples.Converter("a\n\n---\n\nb"));
    }

    [Fact]
    public void Markdown_nunca_renderiza_html_so_descarta_as_etiquetas()
    {
        var blocos = MarkdownTextoSimples.Converter("<b>oi</b> <img src=x onerror=alert(1)>fim <!-- oculto -->");

        var texto = Assert.Single(blocos);
        Assert.DoesNotContain("<", texto);
        Assert.DoesNotContain(">", texto);
        Assert.Contains("oi", texto);
        Assert.Contains("fim", texto);
        Assert.DoesNotContain("oculto", texto);
    }

    [Fact]
    public void Markdown_nao_confunde_sublinhado_de_palavra_nem_cerca_de_codigo()
    {
        Assert.Equal(new[] { "use snake_case_name aqui" }, MarkdownTextoSimples.Converter("use snake_case_name aqui"));
        Assert.Equal(new[] { "codigo *cru*" }, MarkdownTextoSimples.Converter("```\ncodigo *cru*\n```"));
        Assert.Equal(new[] { "preço * 2" }, MarkdownTextoSimples.Converter("preço \\* 2"));
    }

    [Fact]
    public void Markdown_tira_caracteres_de_direcao_e_controle()
    {
        var texto = Assert.Single(MarkdownTextoSimples.Converter("a\u202Eb\0c"));

        Assert.Equal("abc", texto);
    }

    [Fact]
    public void Markdown_patologico_termina_em_tempo_razoavel_sem_estourar()
    {
        var entrada = string.Concat(Enumerable.Repeat("a*", 10000)); // ~20.000 caracteres, o maximo do relatorio
        var relogio = Stopwatch.StartNew();

        var blocos = MarkdownTextoSimples.Converter(entrada);

        relogio.Stop();
        Assert.NotNull(blocos);
        Assert.True(relogio.Elapsed < TimeSpan.FromSeconds(15), $"levou {relogio.Elapsed}");
    }

    // ---------- Limitador ----------

    [Fact]
    public async Task Limitador_so_deixa_entrar_o_maximo_e_devolve_a_vaga_ao_soltar()
    {
        var limitador = new RelatorioConsolidadoLimitador(2, TimeSpan.FromMilliseconds(50), TimeSpan.FromSeconds(60));

        var a = await limitador.EntrarAsync(CancellationToken.None);
        var b = await limitador.EntrarAsync(CancellationToken.None);
        var c = await limitador.EntrarAsync(CancellationToken.None);

        Assert.NotNull(a);
        Assert.NotNull(b);
        Assert.Null(c); // a terceira esperou 50 ms e desistiu

        a!.Dispose();
        var d = await limitador.EntrarAsync(CancellationToken.None);
        Assert.NotNull(d);
        b!.Dispose();
        d!.Dispose();
    }

    [Fact]
    public async Task Soltar_a_vaga_duas_vezes_nao_abre_uma_vaga_a_mais()
    {
        var limitador = new RelatorioConsolidadoLimitador(1, TimeSpan.FromMilliseconds(50), TimeSpan.FromSeconds(60));
        var vaga = await limitador.EntrarAsync(CancellationToken.None);
        Assert.NotNull(vaga);

        vaga!.Dispose();
        vaga.Dispose();

        var primeira = await limitador.EntrarAsync(CancellationToken.None);
        var segunda = await limitador.EntrarAsync(CancellationToken.None);
        Assert.NotNull(primeira);
        Assert.Null(segunda);
        primeira!.Dispose();
    }

    [Fact]
    public async Task Limitador_respeita_o_cancelamento_da_requisicao()
    {
        var limitador = new RelatorioConsolidadoLimitador(1, TimeSpan.FromSeconds(30), TimeSpan.FromSeconds(60));
        using var ocupada = await limitador.EntrarAsync(CancellationToken.None);
        using var cancelamento = new CancellationTokenSource(TimeSpan.FromMilliseconds(50));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => limitador.EntrarAsync(cancelamento.Token));
    }

    [Fact]
    public void Limitador_recusa_maximo_menor_que_um_e_o_padrao_segue_a_decisao()
    {
        Assert.Throws<ArgumentOutOfRangeException>(
            () => new RelatorioConsolidadoLimitador(0, TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(1)));

        var padrao = RelatorioConsolidadoLimitador.Padrao();
        Assert.Equal(TimeSpan.FromSeconds(5), padrao.Espera);
        Assert.Equal(TimeSpan.FromSeconds(60), padrao.TempoMaximo);
        Assert.Equal(1, RelatorioConsolidadoLimites.MaxGeracoesSimultaneas);
        Assert.Equal(60, RelatorioConsolidadoLimites.MaxFotos);
        Assert.Equal(400, RelatorioConsolidadoLimites.MaxRdos);
    }
}
