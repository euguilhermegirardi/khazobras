using KhazObras.Application.Services;
using KhazObras.Infrastructure.Repositories;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>
/// Mascara de leitura do <c>detalhes</c> da auditoria (nada sensivel vaza), validacao da query da listagem geral e padrao
/// de busca do repositorio. Testes diretos, sem HTTP nem banco. Os valores sensiveis abaixo sao sinteticos.
/// </summary>
public sealed class AuditoriaDetalhesMascaraTests
{
    // ===== Chaves sensiveis =====

    [Theory]
    [InlineData("senha")]
    [InlineData("senhaAtual")]
    [InlineData("novaSenha")]
    [InlineData("password")]
    [InlineData("passwordHash")]
    [InlineData("password_hash")]
    [InlineData("TOKEN")]
    [InlineData("access-token")]
    [InlineData("refresh_Token")]
    [InlineData("Secret")]
    [InlineData("clientSecret")]
    [InlineData("chave")]
    [InlineData("storage_key")]
    [InlineData("cpf")]
    [InlineData("CNPJ")]
    [InlineData("cnpj_cpf")]
    [InlineData("telefone")]
    [InlineData("e-mail")]
    [InlineData("E_Mail")]
    [InlineData("email")]
    [InlineData("emailCliente")]
    public void Chave_sensivel_e_reconhecida_sem_caixa_e_ignorando_underline_e_hifen(string chave)
    {
        Assert.True(AuditoriaDetalhesMascara.ChaveSensivel(chave));
    }

    [Theory]
    [InlineData("obraId")]
    [InlineData("etapaId")]
    [InlineData("campos")]
    [InlineData("valor")]
    [InlineData("valorContratado")]
    [InlineData("numero")]
    [InlineData("tipo")]
    [InlineData("quantidade")]
    [InlineData("role")]
    [InlineData("statusNovo")]
    [InlineData("")]
    [InlineData(null)]
    public void Chave_comum_nao_e_sensivel(string? chave)
    {
        Assert.False(AuditoriaDetalhesMascara.ChaveSensivel(chave));
    }

    // ===== Mascara =====

    [Fact]
    public void Valor_de_chave_sensivel_vira_asteriscos_e_o_resto_fica()
    {
        var json = """{"obraId":"11111111-1111-1111-1111-111111111111","senha":"abc123","Password_Hash":"xyz","campos":["nome","ordem"]}""";

        var node = AuditoriaDetalhesMascara.Mascarar(json);

        Assert.NotNull(node);
        Assert.Equal("***", node["senha"]!.GetValue<string>());
        Assert.Equal("***", node["Password_Hash"]!.GetValue<string>());
        Assert.Equal("11111111-1111-1111-1111-111111111111", node["obraId"]!.GetValue<string>());
        Assert.Equal(2, node["campos"]!.AsArray().Count);
        Assert.DoesNotContain("abc123", node.ToJsonString());
        Assert.DoesNotContain("xyz", node.ToJsonString());
    }

    [Fact]
    public void Mascara_vale_em_qualquer_nivel_dentro_de_objetos_e_arrays()
    {
        var json = """
            {"nivel1":{"nivel2":{"cpf":"000.000.000-00","ok":1},"lista":[{"e-mail":"a@b.test","x":2},{"telefone":"+55 00 00000-0000"}]},
             "raiz":[[{"token":"t0k3n"}]]}
            """;

        var texto = AuditoriaDetalhesMascara.MascararTexto(json)!;

        Assert.DoesNotContain("000.000.000-00", texto);
        Assert.DoesNotContain("a@b.test", texto);
        Assert.DoesNotContain("00000-0000", texto);
        Assert.DoesNotContain("t0k3n", texto);
        Assert.Equal(4, CountOccurrences(texto, "***"));
        Assert.Contains("\"ok\":1", texto);
        Assert.Contains("\"x\":2", texto);
    }

    [Fact]
    public void Valor_inteiro_da_chave_sensivel_some_seja_objeto_array_numero_ou_nulo()
    {
        var json = """{"senha":{"a":"segredo-1","b":["segredo-2"]},"tokens":["segredo-3","segredo-4"],"cpf":12345678901,"chaveX":null}""";

        var node = AuditoriaDetalhesMascara.Mascarar(json);

        Assert.NotNull(node);
        foreach (var chave in new[] { "senha", "tokens", "cpf", "chaveX" })
        {
            Assert.Equal("***", node[chave]!.GetValue<string>());
        }

        Assert.DoesNotContain("segredo", node.ToJsonString());
        Assert.DoesNotContain("12345678901", node.ToJsonString());
    }

    [Fact]
    public void Valores_monetarios_e_ids_da_auditoria_financeira_continuam()
    {
        var json = """{"obraId":"11111111-1111-1111-1111-111111111111","numero":"CT-01","valorContratado":150000.50,"valor":1200.75,"referenteMedicaoId":null}""";

        var node = AuditoriaDetalhesMascara.Mascarar(json);

        Assert.NotNull(node);
        Assert.Equal(150000.50m, node["valorContratado"]!.GetValue<decimal>());
        Assert.Equal(1200.75m, node["valor"]!.GetValue<decimal>());
        Assert.Equal("CT-01", node["numero"]!.GetValue<string>());
    }

    [Fact]
    public void Texto_mascarado_continua_json_valido_e_sem_o_segredo()
    {
        var texto = AuditoriaDetalhesMascara.MascararTexto("""{"senhaAtual":"hunter2","obraId":"x"}""");

        Assert.NotNull(texto);
        using var doc = System.Text.Json.JsonDocument.Parse(texto);
        Assert.Equal("***", doc.RootElement.GetProperty("senhaAtual").GetString());
        Assert.DoesNotContain("hunter2", texto);
    }

    // ===== JSON ilegivel =====

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("{\"senha\":")]
    [InlineData("isto nao e json senha=abc123")]
    [InlineData("{senha: 'abc123'}")]
    [InlineData("\"senha=abc123\"")]
    [InlineData("42")]
    [InlineData("true")]
    [InlineData("null")]
    public void Json_ilegivel_vazio_ou_de_raiz_escalar_vira_null_nunca_texto_cru(string? detalhes)
    {
        Assert.Null(AuditoriaDetalhesMascara.Mascarar(detalhes));
        Assert.Null(AuditoriaDetalhesMascara.MascararTexto(detalhes));
    }

    [Fact]
    public void Json_profundo_demais_vira_null()
    {
        var profundo = new string('[', 200) + new string(']', 200);

        Assert.Null(AuditoriaDetalhesMascara.Mascarar(profundo));
    }

    private static int CountOccurrences(string texto, string trecho)
    {
        var total = 0;
        var indice = 0;
        while ((indice = texto.IndexOf(trecho, indice, StringComparison.Ordinal)) >= 0)
        {
            total++;
            indice += trecho.Length;
        }

        return total;
    }

    // ===== Padrao de busca do repositorio (ILIKE ... ESCAPE '\') =====

    [Theory]
    [InlineData(null, null)]
    [InlineData("", null)]
    [InlineData("obra", "%obra%")]
    [InlineData("100%", @"%100\%%")]
    [InlineData("a_b", @"%a\_b%")]
    [InlineData(@"a\b", @"%a\\b%")]
    [InlineData(@"\%_", @"%\\\%\_%")]
    public void Padrao_de_busca_escapa_barra_percentual_e_underline(string? busca, string? esperado)
    {
        Assert.Equal(esperado, LogAuditoriaRepository.PadraoBusca(busca));
    }

    // ===== Validacao da query da listagem geral =====

    private static bool Parse(
        out KhazObras.Application.Abstractions.LogAuditoriaFiltro filtro, out Dictionary<string, string[]> erros,
        int pageIndex = 0, int pageSize = 20, string? acao = null, string? entidade = null, string? userId = null,
        string? de = null, string? ate = null, string? busca = null) =>
        LogAuditoriaService.TryParseConsulta(pageIndex, pageSize, acao, entidade, userId, de, ate, busca, out filtro, out erros);

    [Fact]
    public void Sem_filtros_e_valido_e_o_filtro_fica_vazio()
    {
        Assert.True(Parse(out var filtro, out var erros));

        Assert.Empty(erros);
        Assert.Equal(new KhazObras.Application.Abstractions.LogAuditoriaFiltro(), filtro);
    }

    [Theory]
    [InlineData(-1, 20)]
    [InlineData(0, 0)]
    [InlineData(0, 101)]
    [InlineData(0, -5)]
    public void Paginacao_invalida_vai_em_errors_paginacao(int pageIndex, int pageSize)
    {
        Assert.False(Parse(out _, out var erros, pageIndex, pageSize));

        Assert.True(erros.ContainsKey("paginacao"));
    }

    [Theory]
    [InlineData(0, 1)]
    [InlineData(3, 100)]
    public void Paginacao_nos_limites_e_valida(int pageIndex, int pageSize)
    {
        Assert.True(Parse(out _, out var erros, pageIndex, pageSize));
        Assert.Empty(erros);
    }

    [Fact]
    public void Texto_vazio_ou_so_espacos_equivale_a_filtro_ausente()
    {
        Assert.True(Parse(out var filtro, out _, acao: "  ", entidade: "", userId: " ", de: "", ate: " ", busca: "   "));

        Assert.Equal(new KhazObras.Application.Abstractions.LogAuditoriaFiltro(), filtro);
    }

    [Fact]
    public void Filtros_validos_sao_aparados_e_convertidos()
    {
        var userId = Guid.NewGuid();

        Assert.True(Parse(out var filtro, out _, acao: " obra_criada ", entidade: "obra", userId: userId.ToString(), busca: "  maria  "));

        Assert.Equal("obra_criada", filtro.Acao);
        Assert.Equal("obra", filtro.Entidade);
        Assert.Equal(userId, filtro.UserId);
        Assert.Equal("maria", filtro.Busca);
    }

    [Fact]
    public void Acao_e_entidade_aceitam_100_e_recusam_101_caracteres()
    {
        Assert.True(Parse(out _, out _, acao: new string('a', 100), entidade: new string('e', 100)));

        Assert.False(Parse(out _, out var erros, acao: new string('a', 101), entidade: new string('e', 101)));
        Assert.True(erros.ContainsKey("acao"));
        Assert.True(erros.ContainsKey("entidade"));
    }

    [Fact]
    public void Busca_aceita_150_e_recusa_151_caracteres()
    {
        Assert.True(Parse(out _, out _, busca: new string('b', 150)));

        Assert.False(Parse(out _, out var erros, busca: new string('b', 151)));
        Assert.True(erros.ContainsKey("busca"));
    }

    [Theory]
    [InlineData("a\u0001b")]
    [InlineData("a\0b")]
    [InlineData("a\tb")]
    [InlineData("a\nb")]
    public void Caractere_de_controle_no_meio_do_texto_e_400_em_busca_acao_e_entidade(string texto)
    {
        Assert.False(Parse(out _, out var erros, acao: texto, entidade: texto, busca: texto));

        Assert.True(erros.ContainsKey("acao"));
        Assert.True(erros.ContainsKey("entidade"));
        Assert.True(erros.ContainsKey("busca"));
    }

    [Fact]
    public void Guid_invalido_e_400_em_userId()
    {
        Assert.False(Parse(out _, out var erros, userId: "nao-e-guid"));

        Assert.True(erros.ContainsKey("userId"));
    }

    [Theory]
    [InlineData("2026-1-5")]
    [InlineData("05/01/2026")]
    [InlineData("2026-13-01")]
    [InlineData("2026-02-30")]
    [InlineData("abc")]
    [InlineData("1999-12-31")]
    [InlineData("2101-01-01")]
    public void Data_fora_do_formato_yyyy_MM_dd_ou_do_intervalo_e_400(string data)
    {
        Assert.False(Parse(out _, out var erros, de: data, ate: data));

        Assert.True(erros.ContainsKey("de"));
        Assert.True(erros.ContainsKey("ate"));
    }

    [Fact]
    public void Ate_anterior_a_de_e_400()
    {
        Assert.False(Parse(out _, out var erros, de: "2026-12-10", ate: "2026-12-09"));

        Assert.True(erros.ContainsKey("ate"));
    }

    [Fact]
    public void De_e_ate_sao_inclusivos_e_em_utc_ate_vira_o_dia_seguinte_exclusivo()
    {
        Assert.True(Parse(out var filtro, out _, de: "2026-12-10", ate: "2026-12-10"));

        Assert.Equal(new DateTime(2026, 12, 10, 0, 0, 0, DateTimeKind.Utc), filtro.De!.Value);
        Assert.Equal(new DateTime(2026, 12, 11, 0, 0, 0, DateTimeKind.Utc), filtro.AteExclusivo!.Value);
        Assert.Equal(DateTimeKind.Utc, filtro.De!.Value.Kind);
        Assert.Equal(DateTimeKind.Utc, filtro.AteExclusivo!.Value.Kind);
    }

    [Fact]
    public void Ate_no_ultimo_dia_do_intervalo_nao_estoura()
    {
        Assert.True(Parse(out var filtro, out _, ate: "2100-12-31"));

        Assert.Equal(new DateTime(2101, 1, 1, 0, 0, 0, DateTimeKind.Utc), filtro.AteExclusivo!.Value);
    }

    [Fact]
    public void Varios_erros_vem_juntos()
    {
        Assert.False(Parse(out _, out var erros, pageSize: 0, userId: "x", de: "y", busca: new string('b', 151)));

        Assert.Equal(new[] { "busca", "de", "paginacao", "userId" }, erros.Keys.Order(StringComparer.Ordinal).ToArray());
    }

    [Theory]
    [InlineData("obra", true)]
    [InlineData("financeiro_lancamento", true)]
    [InlineData("a\u0001b", false)]
    [InlineData("a\0b", false)]
    public void Entidade_da_rota_por_entidade_recusa_controle(string entidade, bool valida)
    {
        Assert.Equal(valida, LogAuditoriaService.ValidarEntidade(entidade) is null);
    }

    [Fact]
    public void Entidade_da_rota_aceita_100_e_recusa_101_caracteres()
    {
        Assert.Null(LogAuditoriaService.ValidarEntidade(new string('e', 100)));
        Assert.NotNull(LogAuditoriaService.ValidarEntidade(new string('e', 101)));
    }
}
