using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Services;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using KhazObras.Security.Tests.Fakes;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace KhazObras.Security.Tests.Http;

/// <summary>
/// Historico/Log (SPEC secao 6 item 22), somente Master: pipeline HTTP real com repositorio em memoria.
/// Cobre 401/403 sem consultar o repositorio (a policy barra antes do handler), a listagem geral (paginacao, limites, cada
/// filtro, de/ate inclusivos em UTC, busca, ordem com desempate, usuario nulo/removido, nada sensivel), as opcoes, a
/// rota por entidade (que continua devolvendo texto, agora mascarado) e a auditoria plugada em obra, etapa, lancamento e
/// relatorio fotografico. O SQL real (ILIKE ... ESCAPE, LEFT JOIN, casts) nao e exercitado aqui: o repositorio e falso;
/// o padrao de busca e testado direto em <c>AuditoriaDetalhesMascaraTests</c>.
/// </summary>
public sealed class AuditoriaAdminTests : IClassFixture<ApiFactory>
{
    private const string IdDoGuidQualquer = "11111111-1111-1111-1111-111111111111";

    private static readonly Guid Maria = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000001");
    private static readonly Guid Joao = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000002");
    private static readonly Guid Removido = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000003");
    private static readonly Guid MasterId = Guid.Parse("aaaaaaaa-0000-0000-0000-0000000000ff");

    private static readonly Guid EntObra = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000001");
    private static readonly Guid EntEtapa = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000002");
    private static readonly Guid EntUsuario = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000003");
    private static readonly Guid EntContrato = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000005");
    private static readonly Guid EntPagamento = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000006");

    // Ordem esperada da lista completa: created_at DESC, id DESC (os dois do mesmo instante desempatam pelo id maior primeiro).
    private static readonly string[] OrdemCompleta =
    [
        "pagamento_registrado", "contrato_criado", "empresa_atualizada", "usuario_criado", "etapa_criada", "obra_criada", "ajuste_100%"
    ];

    private readonly ApiFactory _factory;

    public AuditoriaAdminTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(HttpClient Client, FakeLogAuditoriaRepository Logs);

    private static DateTime Utc(int dia, int hora = 0, int minuto = 0, int segundo = 0) =>
        new(2026, 12, dia, hora, minuto, segundo, DateTimeKind.Utc);

    private static async Task SemearAsync(
        FakeLogAuditoriaRepository logs, int idFinal, Guid? userId, string acao, string entidade, Guid? entidadeId, string? detalhes, DateTime criadoEm) =>
        await logs.CreateAsync(new LogAuditoria
        {
            Id = Guid.Parse($"cccccccc-0000-0000-0000-{idFinal:D12}"),
            UserId = userId,
            Acao = acao,
            Entidade = entidade,
            EntidadeId = entidadeId,
            Detalhes = detalhes,
            CreatedAt = criadoEm
        });

    private async Task<Cenario> CriarCenarioAsync()
    {
        var logs = new FakeLogAuditoriaRepository();
        logs.SemearUsuario(Maria, "Maria Souza", "maria@example.com");
        logs.SemearUsuario(Joao, "Joao_Lima", "joao@example.com");

        await SemearAsync(logs, 1, Maria, "obra_criada", "obra", EntObra, null, Utc(10, 10));
        await SemearAsync(logs, 2, Joao, "etapa_criada", "etapa", EntEtapa, $$"""{"obraId":"{{EntObra}}"}""", Utc(10, 23, 59, 59));
        // Autor removido (id que nao existe em users) com payload que NAO deveria ter dado sensivel: a mascara protege mesmo assim.
        await SemearAsync(
            logs, 3, Removido, "usuario_criado", "usuario", EntUsuario,
            """{"role":"Admin","senha":"hunter2","e-mail":"x@y.test","nested":{"CPF":"000.000.000-00"}}""", Utc(11));
        await SemearAsync(logs, 4, null, "empresa_atualizada", "empresa", null, """{"primeiraGravacao":true}""", Utc(11, 8));
        await SemearAsync(logs, 5, Maria, "contrato_criado", "contrato", EntContrato, """{"numero":"CT-01","valorContratado":150000.50}""", Utc(12, 12));
        // Mesmo instante do anterior: desempate por id decrescente. Detalhes ilegivel.
        await SemearAsync(logs, 6, Maria, "pagamento_registrado", "pagamento", EntPagamento, "isto nao e json senha=abc123", Utc(12, 12));
        await SemearAsync(logs, 7, Joao, "ajuste_100%", "estoque", null, "", Utc(9));

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<ILogAuditoriaRepository>(logs);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, logs);
    }

    private static async Task<HttpResponseMessage> GetAsync(Cenario c, string url, UserRole? role = UserRole.Master)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, url);
        if (role is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value, MasterId));
        }

        return await c.Client.SendAsync(request);
    }

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response)
    {
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return doc.RootElement.Clone();
    }

    private static async Task<string[]> AcoesAsync(Cenario c, string query)
    {
        using var response = await GetAsync(c, "/auditoria" + query);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await JsonAsync(response);
        return json.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("acao").GetString()!).ToArray();
    }

    private static async Task<JsonElement> ItemAsync(Cenario c, string acao)
    {
        using var response = await GetAsync(c, $"/auditoria?acao={Uri.EscapeDataString(acao)}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await JsonAsync(response);
        return Assert.Single(json.GetProperty("items").EnumerateArray().ToList());
    }

    // ===== Acesso: so Master =====

    [Theory]
    [InlineData("/auditoria")]
    [InlineData("/auditoria/opcoes")]
    [InlineData("/auditoria/obra/" + IdDoGuidQualquer)]
    public async Task Sem_token_recebe_401_e_o_repositorio_nao_e_consultado(string rota)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetAsync(c, rota, role: null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(0, c.Logs.Leituras);
    }

    [Theory]
    [InlineData(UserRole.Admin, "/auditoria")]
    [InlineData(UserRole.Client, "/auditoria")]
    [InlineData(UserRole.Admin, "/auditoria?pageSize=0&userId=lixo")]
    [InlineData(UserRole.Client, "/auditoria?de=nao-e-data")]
    [InlineData(UserRole.Admin, "/auditoria/opcoes")]
    [InlineData(UserRole.Client, "/auditoria/opcoes")]
    [InlineData(UserRole.Admin, "/auditoria/obra/" + IdDoGuidQualquer)]
    [InlineData(UserRole.Client, "/auditoria/obra/" + IdDoGuidQualquer)]
    public async Task Admin_e_cliente_recebem_403_antes_de_validar_e_o_repositorio_nao_e_consultado(UserRole role, string rota)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetAsync(c, rota, role);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(0, c.Logs.Leituras);
    }

    // ===== Listagem: formato, paginacao e ordem =====

    [Fact]
    public async Task Master_lista_com_envelope_paginado_padrao_e_ordem_com_desempate()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetAsync(c, "/auditoria");
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(7, json.GetProperty("totalItems").GetInt32());
        Assert.Equal(0, json.GetProperty("pageIndex").GetInt32());
        Assert.Equal(20, json.GetProperty("pageSize").GetInt32());
        Assert.Equal(
            OrdemCompleta,
            json.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("acao").GetString()!).ToArray());
        Assert.Equal(1, c.Logs.Leituras);
        Assert.Equal(new LogAuditoriaFiltro(), c.Logs.UltimoFiltro);
    }

    [Fact]
    public async Task Paginacao_devolve_a_fatia_certa_e_pagina_alem_do_fim_vem_vazia()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(OrdemCompleta[3..6], await AcoesAsync(c, "?pageIndex=1&pageSize=3"));
        Assert.Equal(OrdemCompleta[6..], await AcoesAsync(c, "?pageIndex=2&pageSize=3"));
        Assert.Empty(await AcoesAsync(c, "?pageIndex=9&pageSize=3"));

        using var response = await GetAsync(c, "/auditoria?pageIndex=1&pageSize=3");
        var json = await JsonAsync(response);
        Assert.Equal(7, json.GetProperty("totalItems").GetInt32());
        Assert.Equal(1, json.GetProperty("pageIndex").GetInt32());
        Assert.Equal(3, json.GetProperty("pageSize").GetInt32());
    }

    [Fact]
    public async Task Page_size_100_e_aceito_e_chega_ao_repositorio()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(7, (await AcoesAsync(c, "?pageSize=100")).Length);
        Assert.Equal(100, c.Logs.UltimoPageSize);
    }

    [Theory]
    [InlineData("?pageSize=0")]
    [InlineData("?pageSize=101")]
    [InlineData("?pageSize=-1")]
    [InlineData("?pageIndex=-1")]
    public async Task Paginacao_invalida_retorna_400_em_errors_paginacao_sem_consultar(string query)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetAsync(c, "/auditoria" + query);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(json.GetProperty("errors").TryGetProperty("paginacao", out _));
        Assert.Equal(0, c.Logs.Leituras);
    }

    // ===== Filtros =====

    [Fact]
    public async Task Filtro_acao_e_igualdade_exata()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(new[] { "obra_criada" }, await AcoesAsync(c, "?acao=obra_criada"));
        Assert.Empty(await AcoesAsync(c, "?acao=obra"));
        Assert.Empty(await AcoesAsync(c, "?acao=OBRA_CRIADA"));
    }

    [Fact]
    public async Task Filtro_entidade_e_igualdade_exata()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(new[] { "etapa_criada" }, await AcoesAsync(c, "?entidade=etapa"));
        Assert.Empty(await AcoesAsync(c, "?entidade=eta"));
    }

    [Fact]
    public async Task Filtro_userId_traz_so_as_acoes_do_usuario_inclusive_o_removido()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(new[] { "pagamento_registrado", "contrato_criado", "obra_criada" }, await AcoesAsync(c, $"?userId={Maria}"));
        Assert.Equal(new[] { "usuario_criado" }, await AcoesAsync(c, $"?userId={Removido}"));
        Assert.Empty(await AcoesAsync(c, $"?userId={Guid.NewGuid()}"));
    }

    [Fact]
    public async Task Busca_acha_por_acao_entidade_nome_e_email_do_autor_sem_diferenciar_caixa()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(new[] { "contrato_criado" }, await AcoesAsync(c, "?busca=CONTRATO"));
        Assert.Equal(new[] { "pagamento_registrado", "contrato_criado", "obra_criada" }, await AcoesAsync(c, "?busca=souza"));
        Assert.Equal(new[] { "etapa_criada", "ajuste_100%" }, await AcoesAsync(c, "?busca=JOAO@EXAMPLE"));
        Assert.Equal(new[] { "etapa_criada", "ajuste_100%" }, await AcoesAsync(c, "?busca=Joao_Lima"));
        Assert.Empty(await AcoesAsync(c, "?busca=ninguem"));
    }

    [Fact]
    public async Task Busca_chega_ao_repositorio_como_texto_literal_com_percentual_e_underline_e_barra()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(new[] { "ajuste_100%" }, await AcoesAsync(c, "?busca=100%25"));
        Assert.Equal("100%", c.Logs.UltimoFiltro!.Busca);

        // O escape (%, _ e \ viram texto) acontece no repositorio real: LogAuditoriaRepository.PadraoBusca, testado direto.
        Assert.Empty(await AcoesAsync(c, "?busca=%25ob%25"));
        await AcoesAsync(c, "?busca=a%5Cb");
        Assert.Equal(@"a\b", c.Logs.UltimoFiltro!.Busca);
    }

    [Fact]
    public async Task Busca_vazia_ou_so_espacos_equivale_a_nenhum_filtro()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(7, (await AcoesAsync(c, "?busca=")).Length);
        Assert.Null(c.Logs.UltimoFiltro!.Busca);
        Assert.Equal(7, (await AcoesAsync(c, "?busca=%20%20&acao=&entidade=%20&userId=")).Length);
        Assert.Equal(new LogAuditoriaFiltro(), c.Logs.UltimoFiltro);
    }

    [Fact]
    public async Task De_e_ate_sao_inclusivos_e_em_utc()
    {
        var c = await CriarCenarioAsync();

        // etapa_criada foi 10/12 23:59:59 UTC (dentro de ate=10); usuario_criado foi 11/12 00:00:00 UTC (fora de ate=10, dentro de de=11).
        Assert.Equal(new[] { "etapa_criada", "obra_criada", "ajuste_100%" }, await AcoesAsync(c, "?ate=2026-12-10"));
        Assert.Equal(new[] { "pagamento_registrado", "contrato_criado", "empresa_atualizada", "usuario_criado" }, await AcoesAsync(c, "?de=2026-12-11"));
        Assert.Equal(new[] { "etapa_criada", "obra_criada" }, await AcoesAsync(c, "?de=2026-12-10&ate=2026-12-10"));
        Assert.Equal(new[] { "empresa_atualizada", "usuario_criado" }, await AcoesAsync(c, "?de=2026-12-11&ate=2026-12-11"));
    }

    [Fact]
    public async Task De_e_ate_chegam_ao_repositorio_como_instantes_utc()
    {
        var c = await CriarCenarioAsync();

        await AcoesAsync(c, "?de=2026-12-11&ate=2026-12-11");

        Assert.Equal(Utc(11), c.Logs.UltimoFiltro!.De!.Value);
        Assert.Equal(Utc(12), c.Logs.UltimoFiltro!.AteExclusivo!.Value);
        Assert.Equal(DateTimeKind.Utc, c.Logs.UltimoFiltro!.De!.Value.Kind);
        Assert.Equal(DateTimeKind.Utc, c.Logs.UltimoFiltro!.AteExclusivo!.Value.Kind);
    }

    [Fact]
    public async Task Filtros_se_combinam_com_e()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(new[] { "obra_criada" }, await AcoesAsync(c, $"?entidade=obra&userId={Maria}"));
        Assert.Empty(await AcoesAsync(c, $"?acao=obra_criada&userId={Joao}"));
        Assert.Equal(new[] { "contrato_criado" }, await AcoesAsync(c, $"?userId={Maria}&de=2026-12-12&ate=2026-12-12&busca=contrato"));
    }

    [Theory]
    [InlineData("?userId=nao-e-guid", "userId")]
    [InlineData("?de=2026-1-5", "de")]
    [InlineData("?de=05/01/2026", "de")]
    [InlineData("?ate=2026-02-30", "ate")]
    [InlineData("?de=2026-12-10&ate=2026-12-09", "ate")]
    [InlineData("?acao=a%01b", "acao")]
    [InlineData("?entidade=a%00b", "entidade")]
    [InlineData("?busca=a%01b", "busca")]
    public async Task Filtro_invalido_retorna_400_com_errors_por_campo_sem_consultar(string query, string campo)
    {
        var c = await CriarCenarioAsync();

        using var response = await GetAsync(c, "/auditoria" + query);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(json.GetProperty("errors").TryGetProperty(campo, out _), $"esperava errors.{campo}");
        Assert.Equal(0, c.Logs.Leituras);
    }

    [Fact]
    public async Task Acao_entidade_e_busca_acima_do_limite_retornam_400()
    {
        var c = await CriarCenarioAsync();

        using var acao = await GetAsync(c, "/auditoria?acao=" + new string('a', 101));
        using var entidade = await GetAsync(c, "/auditoria?entidade=" + new string('e', 101));
        using var busca = await GetAsync(c, "/auditoria?busca=" + new string('b', 151));
        using var buscaNoLimite = await GetAsync(c, "/auditoria?busca=" + new string('b', 150));

        Assert.Equal(HttpStatusCode.BadRequest, acao.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, entidade.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, busca.StatusCode);
        Assert.Equal(HttpStatusCode.OK, buscaNoLimite.StatusCode);
    }

    // ===== Item: autor, entidade e detalhes =====

    [Fact]
    public async Task Item_tem_exatamente_os_campos_do_contrato_e_nenhuma_coluna_do_usuario_alem_de_nome_e_email()
    {
        var c = await CriarCenarioAsync();

        var item = await ItemAsync(c, "obra_criada");

        Assert.Equal(
            new[] { "acao", "createdAt", "detalhes", "entidade", "entidadeId", "id", "userId", "usuarioEmail", "usuarioNome" },
            item.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal).ToArray());
        Assert.Equal(Maria, item.GetProperty("userId").GetGuid());
        Assert.Equal("Maria Souza", item.GetProperty("usuarioNome").GetString());
        Assert.Equal("maria@example.com", item.GetProperty("usuarioEmail").GetString());
        Assert.Equal("obra", item.GetProperty("entidade").GetString());
        Assert.Equal(EntObra, item.GetProperty("entidadeId").GetGuid());
        Assert.Equal(JsonValueKind.Null, item.GetProperty("detalhes").ValueKind);
        Assert.Equal(Utc(10, 10), item.GetProperty("createdAt").GetDateTime().ToUniversalTime());
    }

    [Fact]
    public async Task Item_sem_autor_tem_user_id_e_campos_do_usuario_nulos_e_entidade_id_pode_ser_nulo()
    {
        var c = await CriarCenarioAsync();

        var item = await ItemAsync(c, "empresa_atualizada");

        Assert.Equal(JsonValueKind.Null, item.GetProperty("userId").ValueKind);
        Assert.Equal(JsonValueKind.Null, item.GetProperty("usuarioNome").ValueKind);
        Assert.Equal(JsonValueKind.Null, item.GetProperty("usuarioEmail").ValueKind);
        Assert.Equal(JsonValueKind.Null, item.GetProperty("entidadeId").ValueKind);
        Assert.True(item.GetProperty("detalhes").GetProperty("primeiraGravacao").GetBoolean());
    }

    [Fact]
    public async Task Item_de_usuario_removido_mantem_o_user_id_com_nome_e_email_nulos()
    {
        var c = await CriarCenarioAsync();

        var item = await ItemAsync(c, "usuario_criado");

        Assert.Equal(Removido, item.GetProperty("userId").GetGuid());
        Assert.Equal(JsonValueKind.Null, item.GetProperty("usuarioNome").ValueKind);
        Assert.Equal(JsonValueKind.Null, item.GetProperty("usuarioEmail").ValueKind);
    }

    [Fact]
    public async Task Detalhes_na_listagem_e_objeto_json_e_null_quando_vazio_ou_ilegivel()
    {
        var c = await CriarCenarioAsync();

        var etapa = await ItemAsync(c, "etapa_criada");
        var ilegivel = await ItemAsync(c, "pagamento_registrado");
        var vazio = await ItemAsync(c, "ajuste_100%");

        Assert.Equal(JsonValueKind.Object, etapa.GetProperty("detalhes").ValueKind);
        Assert.Equal(EntObra, etapa.GetProperty("detalhes").GetProperty("obraId").GetGuid());
        Assert.Equal(JsonValueKind.Null, ilegivel.GetProperty("detalhes").ValueKind);
        Assert.Equal(JsonValueKind.Null, vazio.GetProperty("detalhes").ValueKind);
    }

    // ===== Nada sensivel vaza =====

    [Fact]
    public async Task Listagem_mascara_chaves_sensiveis_e_nunca_devolve_json_ilegivel_cru()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetAsync(c, "/auditoria");
        var corpo = await response.Content.ReadAsStringAsync();

        Assert.DoesNotContain("hunter2", corpo);
        Assert.DoesNotContain("x@y.test", corpo);
        Assert.DoesNotContain("000.000.000-00", corpo);
        Assert.DoesNotContain("abc123", corpo);
        Assert.DoesNotContain("isto nao e json", corpo);
        Assert.DoesNotContain("hash", corpo, StringComparison.OrdinalIgnoreCase);

        var usuario = await ItemAsync(c, "usuario_criado");
        var detalhes = usuario.GetProperty("detalhes");
        Assert.Equal("***", detalhes.GetProperty("senha").GetString());
        Assert.Equal("***", detalhes.GetProperty("e-mail").GetString());
        Assert.Equal("***", detalhes.GetProperty("nested").GetProperty("CPF").GetString());
        Assert.Equal("Admin", detalhes.GetProperty("role").GetString());
    }

    [Fact]
    public async Task Valores_monetarios_da_auditoria_financeira_continuam_visiveis_ao_master()
    {
        var c = await CriarCenarioAsync();

        var contrato = await ItemAsync(c, "contrato_criado");

        Assert.Equal(150000.50m, contrato.GetProperty("detalhes").GetProperty("valorContratado").GetDecimal());
        Assert.Equal("CT-01", contrato.GetProperty("detalhes").GetProperty("numero").GetString());
    }

    [Fact]
    public async Task Servico_mascara_tambem_a_leitura_por_entidade_usada_pelo_historico_do_relatorio_mensal()
    {
        var logs = new FakeLogAuditoriaRepository();
        var servico = new LogAuditoriaService(logs);
        var relatorioId = Guid.NewGuid();
        await servico.RegistrarAsync(
            Guid.NewGuid(), "relatorio_mensal_editado", "relatorio_mensal", relatorioId,
            """{"obraId":"x","campos":["conteudo"],"token":"t0k3n"}""");

        var lidos = await servico.GetByEntidadeAsync("relatorio_mensal", relatorioId);

        var detalhes = Assert.Single(lidos).Detalhes!;
        Assert.DoesNotContain("t0k3n", detalhes);
        using var doc = JsonDocument.Parse(detalhes);
        Assert.Equal("***", doc.RootElement.GetProperty("token").GetString());
        Assert.Equal("conteudo", doc.RootElement.GetProperty("campos")[0].GetString());
    }

    // ===== Opcoes e colisao de rotas =====

    [Fact]
    public async Task Opcoes_devolve_acoes_e_entidades_distintas_e_ordenadas()
    {
        var c = await CriarCenarioAsync();
        await SemearAsync(c.Logs, 8, Maria, "obra_criada", "obra", Guid.NewGuid(), null, Utc(13));

        using var response = await GetAsync(c, "/auditoria/opcoes");
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            new[] { "ajuste_100%", "contrato_criado", "empresa_atualizada", "etapa_criada", "obra_criada", "pagamento_registrado", "usuario_criado" },
            json.GetProperty("acoes").EnumerateArray().Select(e => e.GetString()!).ToArray());
        Assert.Equal(
            new[] { "contrato", "empresa", "estoque", "etapa", "obra", "pagamento", "usuario" },
            json.GetProperty("entidades").EnumerateArray().Select(e => e.GetString()!).ToArray());
    }

    [Fact]
    public async Task Opcoes_nao_colide_com_a_rota_por_entidade_e_a_rota_por_entidade_segue_funcionando()
    {
        var c = await CriarCenarioAsync();

        using var opcoes = await GetAsync(c, "/auditoria/opcoes");
        using var porEntidade = await GetAsync(c, $"/auditoria/obra/{EntObra}");
        using var lista = await GetAsync(c, "/auditoria");

        Assert.Equal(JsonValueKind.Object, (await JsonAsync(opcoes)).ValueKind);
        Assert.Equal(JsonValueKind.Array, (await JsonAsync(porEntidade)).ValueKind);
        Assert.True((await JsonAsync(lista)).TryGetProperty("items", out _));
    }

    // ===== Rota por entidade (contrato anterior) =====

    [Fact]
    public async Task Rota_por_entidade_mantem_o_contrato_com_detalhes_como_texto_e_aplica_a_mascara()
    {
        var c = await CriarCenarioAsync();

        using var usuario = await GetAsync(c, $"/auditoria/usuario/{EntUsuario}");
        var corpoUsuario = await usuario.Content.ReadAsStringAsync();
        var itens = JsonDocument.Parse(corpoUsuario).RootElement;

        Assert.Equal(HttpStatusCode.OK, usuario.StatusCode);
        var item = Assert.Single(itens.EnumerateArray().ToList());
        Assert.Equal(
            new[] { "acao", "createdAt", "detalhes", "entidade", "entidadeId", "id", "userId" },
            item.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal).ToArray());
        Assert.Equal(JsonValueKind.String, item.GetProperty("detalhes").ValueKind);
        Assert.DoesNotContain("hunter2", corpoUsuario);
        Assert.DoesNotContain("x@y.test", corpoUsuario);
        Assert.Contains("***", item.GetProperty("detalhes").GetString());

        using var ilegivel = await GetAsync(c, $"/auditoria/pagamento/{EntPagamento}");
        var corpoIlegivel = await ilegivel.Content.ReadAsStringAsync();
        var itemIlegivel = Assert.Single(JsonDocument.Parse(corpoIlegivel).RootElement.EnumerateArray().ToList());
        Assert.Equal(JsonValueKind.Null, itemIlegivel.GetProperty("detalhes").ValueKind);
        Assert.DoesNotContain("abc123", corpoIlegivel);
    }

    [Fact]
    public async Task Rota_por_entidade_com_entidade_acima_de_100_caracteres_retorna_400_sem_consultar()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetAsync(c, $"/auditoria/{new string('e', 101)}/{EntObra}");
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(json.GetProperty("errors").TryGetProperty("entidade", out _));
        Assert.Equal(0, c.Logs.Leituras);
    }

    [Fact]
    public async Task Rota_por_entidade_com_100_caracteres_passa()
    {
        var c = await CriarCenarioAsync();

        using var response = await GetAsync(c, $"/auditoria/{new string('e', 100)}/{EntObra}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // O caso "entidade com caractere de controle" fica em AuditoriaDetalhesMascaraTests (ValidarEntidade, o mesmo metodo que o
    // handler chama): o %01 na URL depende de como o TestServer decodifica o caminho e seria um teste fragil.

    // ===== Auditoria plugada nos modulos que ainda nao gravavam =====

    private sealed record Plug(
        HttpClient Client,
        FakeLogAuditoriaRepository Logs,
        FakeObraRepository Obras,
        FakeEtapaRepository Etapas,
        Guid ObraId,
        Guid AtorId);

    private async Task<Plug> CriarPlugAsync()
    {
        var logs = new FakeLogAuditoriaRepository();
        var obras = new FakeObraRepository();
        var etapas = new FakeEtapaRepository();
        var obraId = Guid.NewGuid();
        await obras.CreateAsync(new Obra { Id = obraId, Nome = "Obra A", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });

        // O ator do token precisa existir: POST/PUT /obras recusam (401) usuario inexistente antes de gravar.
        var atorId = Guid.NewGuid();
        var usuarios = new FakeUserRepository();
        await usuarios.CreateAsync(new User
        {
            Id = atorId,
            Name = "Ator",
            Email = "ator@example.com",
            PasswordHash = "x",
            Role = UserRole.Admin,
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<IUserRepository>(usuarios);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<IEtapaRepository>(etapas);
                services.AddSingleton<IUserObraRepository>(new FakeUserObraRepository());
                services.AddSingleton<IFinanceiroLancamentoRepository>(new FakeFinanceiroRepository());
                services.AddSingleton<IRelatorioFotograficoRepository>(new FakeRelatorioFotograficoRepository());
                services.AddSingleton<IStorageService>(new FakeStorageService());
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Plug(client, logs, obras, etapas, obraId, atorId);
    }

    private static async Task<HttpResponseMessage> EnviarAsync(Plug p, HttpMethod metodo, string url, UserRole? role, object? corpo = null)
    {
        var request = new HttpRequestMessage(metodo, url);
        if (role is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value, p.AtorId));
        }

        if (corpo is not null)
        {
            request.Content = JsonContent.Create(corpo);
        }

        return await p.Client.SendAsync(request);
    }

    private static object CorpoEtapaAtualizada() => new
    {
        nome = "Fundacao revisada",
        ordem = 2,
        percentualPeso = 30m,
        dataInicioPrevista = "2026-01-10",
        dataFimPrevista = "2026-02-10",
        dataInicioReal = "2026-01-12",
        dataFimReal = (string?)null,
        status = "em_andamento",
        percentualConcluido = 40m
    };

    [Fact]
    public async Task Post_obras_audita_obra_criada_com_o_ator_do_token_e_sem_detalhes()
    {
        var p = await CriarPlugAsync();

        using var response = await EnviarAsync(p, HttpMethod.Post, "/obras", UserRole.Admin, new { nome = "Casa Silva", valorContratado = 250000m });
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var log = Assert.Single(p.Logs.Logs);
        Assert.Equal(p.AtorId, log.UserId);
        Assert.Equal("obra_criada", log.Acao);
        Assert.Equal("obra", log.Entidade);
        Assert.Equal(json.GetProperty("id").GetGuid(), log.EntidadeId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Post_obras_recusado_nao_audita()
    {
        var p = await CriarPlugAsync();

        using var invalida = await EnviarAsync(p, HttpMethod.Post, "/obras", UserRole.Admin, new { nome = "", valorContratado = 0m });
        using var cliente = await EnviarAsync(p, HttpMethod.Post, "/obras", UserRole.Client, new { nome = "Casa", valorContratado = 1m });
        using var anonimo = await EnviarAsync(p, HttpMethod.Post, "/obras", null, new { nome = "Casa", valorContratado = 1m });

        Assert.Equal(HttpStatusCode.BadRequest, invalida.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, cliente.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, anonimo.StatusCode);
        Assert.Empty(p.Logs.Logs);
    }

    [Fact]
    public async Task Post_etapas_e_put_etapas_auditam_so_com_o_id_da_obra()
    {
        var p = await CriarPlugAsync();

        using var criada = await EnviarAsync(p, HttpMethod.Post, "/etapas", UserRole.Admin, new { obraId = p.ObraId, nome = "Etapa Sigilosa", ordem = 1, percentualPeso = 10m });
        var etapaId = (await JsonAsync(criada)).GetProperty("id").GetGuid();
        using var atualizada = await EnviarAsync(p, HttpMethod.Put, $"/etapas/{etapaId}", UserRole.Admin, CorpoEtapaAtualizada());

        Assert.Equal(HttpStatusCode.Created, criada.StatusCode);
        Assert.Equal(HttpStatusCode.OK, atualizada.StatusCode);
        Assert.Equal(new[] { "etapa_criada", "etapa_atualizada" }, p.Logs.Logs.Select(l => l.Acao).ToArray());
        foreach (var log in p.Logs.Logs)
        {
            Assert.Equal(p.AtorId, log.UserId);
            Assert.Equal("etapa", log.Entidade);
            Assert.Equal(etapaId, log.EntidadeId);
            using var detalhes = JsonDocument.Parse(log.Detalhes!);
            Assert.Equal(new[] { "obraId" }, detalhes.RootElement.EnumerateObject().Select(x => x.Name).ToArray());
            Assert.Equal(p.ObraId, detalhes.RootElement.GetProperty("obraId").GetGuid());
            Assert.DoesNotContain("Sigilosa", log.Detalhes);
        }
    }

    [Fact]
    public async Task Etapa_recusada_nao_audita()
    {
        var p = await CriarPlugAsync();

        using var cliente = await EnviarAsync(p, HttpMethod.Post, "/etapas", UserRole.Client, new { obraId = p.ObraId, nome = "X", ordem = 1, percentualPeso = 10m });
        using var invalida = await EnviarAsync(p, HttpMethod.Post, "/etapas", UserRole.Admin, new { obraId = p.ObraId, nome = "", ordem = 1, percentualPeso = 10m });
        using var inexistente = await EnviarAsync(p, HttpMethod.Put, $"/etapas/{Guid.NewGuid()}", UserRole.Admin, CorpoEtapaAtualizada());
        using var putCliente = await EnviarAsync(p, HttpMethod.Put, $"/etapas/{Guid.NewGuid()}", UserRole.Client, CorpoEtapaAtualizada());

        Assert.Equal(HttpStatusCode.Forbidden, cliente.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, invalida.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, inexistente.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, putCliente.StatusCode);
        Assert.Empty(p.Logs.Logs);
    }

    [Fact]
    public async Task Post_lancamento_audita_lancamento_criado_so_com_o_id_da_obra_sem_valor_nem_descricao()
    {
        var p = await CriarPlugAsync();
        var corpo = new { obraId = p.ObraId, categoria = "material", descricao = "Areia Reservada", valor = 8123.45m, dataLancamento = "2026-10-12", mesCompetencia = "2026-10-01" };

        using var response = await EnviarAsync(p, HttpMethod.Post, "/financeiro/lancamentos", UserRole.Admin, corpo);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var log = Assert.Single(p.Logs.Logs);
        Assert.Equal(p.AtorId, log.UserId);
        Assert.Equal("lancamento_criado", log.Acao);
        Assert.Equal("financeiro_lancamento", log.Entidade);
        Assert.Equal(json.GetProperty("id").GetGuid(), log.EntidadeId);
        using var detalhes = JsonDocument.Parse(log.Detalhes!);
        Assert.Equal(new[] { "obraId" }, detalhes.RootElement.EnumerateObject().Select(x => x.Name).ToArray());
        Assert.DoesNotContain("8123", log.Detalhes);
        Assert.DoesNotContain("Reservada", log.Detalhes);
    }

    [Fact]
    public async Task Lancamento_em_obra_inexistente_nao_audita()
    {
        var p = await CriarPlugAsync();
        var corpo = new { obraId = Guid.NewGuid(), categoria = "material", descricao = "Areia", valor = 10m, dataLancamento = "2026-10-12", mesCompetencia = "2026-10-01" };

        using var response = await EnviarAsync(p, HttpMethod.Post, "/financeiro/lancamentos", UserRole.Admin, corpo);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Empty(p.Logs.Logs);
    }

    [Fact]
    public async Task Post_relatorio_fotografico_audita_so_com_o_id_da_obra_sem_titulo()
    {
        var p = await CriarPlugAsync();
        var corpo = new { obraId = p.ObraId, tipo = "mensal", etapaId = (Guid?)null, titulo = "Titulo Reservado", competencia = "2026-10-01" };

        using var response = await EnviarAsync(p, HttpMethod.Post, "/relatorios-fotograficos", UserRole.Admin, corpo);
        var json = await JsonAsync(response);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var log = Assert.Single(p.Logs.Logs);
        Assert.Equal(p.AtorId, log.UserId);
        Assert.Equal("relatorio_fotografico_criado", log.Acao);
        Assert.Equal("relatorio_fotografico", log.Entidade);
        Assert.Equal(json.GetProperty("id").GetGuid(), log.EntidadeId);
        using var detalhes = JsonDocument.Parse(log.Detalhes!);
        Assert.Equal(new[] { "obraId" }, detalhes.RootElement.EnumerateObject().Select(x => x.Name).ToArray());
        Assert.DoesNotContain("Reservado", log.Detalhes);
    }

    [Fact]
    public async Task Relatorio_fotografico_recusado_nao_audita()
    {
        var p = await CriarPlugAsync();
        var corpo = new { obraId = p.ObraId, tipo = "mensal", etapaId = (Guid?)null, titulo = "X", competencia = "2026-10-01" };
        var inexistente = new { obraId = Guid.NewGuid(), tipo = "mensal", etapaId = (Guid?)null, titulo = "X", competencia = "2026-10-01" };

        using var cliente = await EnviarAsync(p, HttpMethod.Post, "/relatorios-fotograficos", UserRole.Client, corpo);
        using var semObra = await EnviarAsync(p, HttpMethod.Post, "/relatorios-fotograficos", UserRole.Admin, inexistente);

        Assert.Equal(HttpStatusCode.Forbidden, cliente.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, semObra.StatusCode);
        Assert.Empty(p.Logs.Logs);
    }
}
