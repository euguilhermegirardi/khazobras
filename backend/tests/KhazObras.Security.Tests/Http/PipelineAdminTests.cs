using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using KhazObras.Application.Abstractions;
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
/// Modulo Pipeline (SPEC secao 6 item 18), cadastro global sem escopo de obra: pipeline HTTP real com repositorios em
/// memoria. Politica AdminOrMaster em TODAS as rotas (401 sem token, 403 Client, nada muda), feliz de cada rota, 404
/// antes do corpo, 400 por validacao (e JSON/tipo malformado, nunca 500), busca literal, filtro por etapa (invalida =
/// 400), dado antigo com etapa fora da lista (GET nao quebra), auditoria sem dado do cliente potencial e ator
/// inexistente = 401 sem gravar. Nao ha 409 (sem unicidade nem maquina de estados).
/// </summary>
public sealed class PipelineAdminTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public PipelineAdminTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(
        HttpClient Client,
        FakePipelineRepository Pipeline,
        FakeLogAuditoriaRepository Logs,
        Guid AtorId,
        Guid SilvaId,
        Guid AzulId,
        Guid AntigoId);

    /// <summary>
    /// Tres oportunidades, da mais nova para a mais antiga: "Casa Azul" (lead, sem valor), "Reforma Silva" (proposta,
    /// 150000,50, 60%) e "Antigo SA" (etapa antiga "Em Analise", fora da lista).
    /// </summary>
    private async Task<Cenario> CriarCenarioAsync()
    {
        var pipeline = new FakePipelineRepository();
        var logs = new FakeLogAuditoriaRepository();
        var agora = DateTime.UtcNow;

        var azulId = Guid.NewGuid();
        pipeline.Semear(new Pipeline
        {
            Id = azulId,
            NomeClientePotencial = "Casa Azul",
            EtapaFunil = "lead",
            CreatedAt = agora.AddHours(-1),
            UpdatedAt = agora.AddHours(-1)
        });

        var silvaId = Guid.NewGuid();
        pipeline.Semear(new Pipeline
        {
            Id = silvaId,
            NomeClientePotencial = "Reforma Silva",
            ValorEstimado = 150000.50m,
            Probabilidade = 60m,
            EtapaFunil = "proposta",
            CreatedAt = agora.AddHours(-2),
            UpdatedAt = agora.AddHours(-2)
        });

        var antigoId = Guid.NewGuid();
        pipeline.Semear(new Pipeline
        {
            Id = antigoId,
            NomeClientePotencial = "Antigo SA",
            ValorEstimado = 1000m,
            EtapaFunil = "Em Analise",
            CreatedAt = agora.AddHours(-3),
            UpdatedAt = agora.AddHours(-3)
        });

        // O ator existe no banco (escrita confere; token de usuario inexistente = 401).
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
                services.AddSingleton<IPipelineRepository>(pipeline);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<IUserRepository>(usuarios);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, pipeline, logs, atorId, silvaId, azulId, antigoId);
    }

    private static HttpRequestMessage Pedido(HttpMethod metodo, string rota, UserRole? role, Guid? atorId = null, object? corpo = null)
    {
        var request = new HttpRequestMessage(metodo, rota);
        if (role is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value, atorId));
        }

        if (corpo is not null)
        {
            request.Content = JsonContent.Create(corpo);
        }

        return request;
    }

    /// <summary>Corpo como texto JSON cru (para tipos errados e JSON quebrado).</summary>
    private static HttpRequestMessage PedidoJson(HttpMethod metodo, string rota, Cenario c, string json, UserRole role = UserRole.Admin)
    {
        var request = new HttpRequestMessage(metodo, rota)
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json")
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role, c.AtorId));
        return request;
    }

    private static async Task<HttpStatusCode> EnviarAsync(Cenario c, HttpRequestMessage request)
    {
        using var response = await c.Client.SendAsync(request);
        return response.StatusCode;
    }

    private static async Task<List<string?>> NomesAsync(Cenario c, string query = "")
    {
        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/pipeline" + query, UserRole.Admin, c.AtorId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.EnumerateArray().Select(e => e.GetProperty("nomeClientePotencial").GetString()).ToList();
    }

    private static void AssertNadaMudou(Cenario c)
    {
        Assert.Equal(0, c.Pipeline.Gravacoes);
        Assert.Equal(3, c.Pipeline.Itens.Count);
        var silva = c.Pipeline.Itens.Single(p => p.Id == c.SilvaId);
        Assert.Equal("Reforma Silva", silva.NomeClientePotencial);
        Assert.Equal(150000.50m, silva.ValorEstimado);
        Assert.Equal(60m, silva.Probabilidade);
        Assert.Equal("proposta", silva.EtapaFunil);
        Assert.Equal("lead", c.Pipeline.Itens.Single(p => p.Id == c.AzulId).EtapaFunil);
        Assert.Equal("Em Analise", c.Pipeline.Itens.Single(p => p.Id == c.AntigoId).EtapaFunil);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- 401 / 403 em TODAS as rotas (inclusive as que ja existiam) ----------

    private static HttpRequestMessage Rota(string nome, Cenario c, UserRole? role) => nome switch
    {
        "GET lista" => Pedido(HttpMethod.Get, "/pipeline", role, c.AtorId),
        "GET detalhe" => Pedido(HttpMethod.Get, $"/pipeline/{c.SilvaId}", role, c.AtorId),
        "POST" => Pedido(HttpMethod.Post, "/pipeline", role, c.AtorId, new { nomeClientePotencial = "Novo", etapaFunil = "lead" }),
        "PUT" => Pedido(HttpMethod.Put, $"/pipeline/{c.SilvaId}", role, c.AtorId, new { nomeClientePotencial = "Alterado", etapaFunil = "ganho" }),
        "DELETE" => Pedido(HttpMethod.Delete, $"/pipeline/{c.SilvaId}", role, c.AtorId),
        _ => throw new ArgumentOutOfRangeException(nameof(nome))
    };

    [Theory]
    [InlineData("GET lista")]
    [InlineData("GET detalhe")]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public async Task Sem_token_retorna_401_e_nada_muda(string rota)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Rota(rota, c, role: null)));

        AssertNadaMudou(c);
    }

    [Theory]
    [InlineData("GET lista")]
    [InlineData("GET detalhe")]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public async Task Cliente_recebe_403_sem_corpo_e_nada_muda(string rota)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Rota(rota, c, UserRole.Client));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var corpo = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Silva", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("150000", corpo);
        AssertNadaMudou(c);
    }

    // ---------- Criar ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Post_retorna_201_com_location_aparado_etapa_em_pascal_e_audita_so_o_id(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, "/pipeline", role, c.AtorId,
            new { nomeClientePotencial = "  Padaria Sol  ", valorEstimado = 25000.75m, probabilidade = 33.5m, etapaFunil = " Negociacao " }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var raiz = json.RootElement;
        var id = raiz.GetProperty("id").GetGuid();
        Assert.Equal($"/pipeline/{id}", response.Headers.Location!.OriginalString);
        Assert.Equal("Padaria Sol", raiz.GetProperty("nomeClientePotencial").GetString());
        Assert.Equal(25000.75m, raiz.GetProperty("valorEstimado").GetDecimal());
        Assert.Equal(33.5m, raiz.GetProperty("probabilidade").GetDecimal());
        Assert.Equal("Negociacao", raiz.GetProperty("etapaFunil").GetString());

        var gravado = c.Pipeline.Itens.Single(p => p.Id == id);
        Assert.Equal("negociacao", gravado.EtapaFunil); // guardado como codigo em minusculas
        Assert.Equal(4, c.Pipeline.Itens.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("pipeline_criado", log.Acao);
        Assert.Equal("pipeline", log.Entidade);
        Assert.Equal(id, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Post_aceita_so_nome_e_etapa_valor_e_probabilidade_ficam_nulos()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, "/pipeline", UserRole.Admin, c.AtorId,
            new { nomeClientePotencial = "So nome", etapaFunil = "lead" }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("valorEstimado").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("probabilidade").ValueKind);
    }

    [Theory]
    [InlineData("lead", "Lead")]
    [InlineData("contato", "Contato")]
    [InlineData("proposta", "Proposta")]
    [InlineData("negociacao", "Negociacao")]
    [InlineData("ganho", "Ganho")]
    [InlineData("perdido", "Perdido")]
    [InlineData("GANHO", "Ganho")]
    [InlineData("Perdido", "Perdido")]
    public async Task Post_aceita_cada_etapa_em_snake_case_ou_pascal_e_responde_em_pascal(string entrada, string saida)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, "/pipeline", UserRole.Admin, c.AtorId,
            new { nomeClientePotencial = "Etapa", etapaFunil = entrada }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(saida, json.RootElement.GetProperty("etapaFunil").GetString());
    }

    [Theory]
    [InlineData("ganho", 40)]
    [InlineData("perdido", 80)]
    public async Task Etapa_ganho_ou_perdido_nao_forca_a_probabilidade(string etapa, int probabilidade)
    {
        // Decisao: probabilidade e etapa ficam livres (nao ha regra ganho=100 / perdido=0).
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, "/pipeline", UserRole.Admin, c.AtorId,
            new { nomeClientePotencial = "Livre", probabilidade, etapaFunil = etapa }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal((decimal)probabilidade, json.RootElement.GetProperty("probabilidade").GetDecimal());
    }

    [Fact]
    public async Task Post_aceita_limites_maximos()
    {
        var c = await CriarCenarioAsync();
        var corpo = new
        {
            nomeClientePotencial = new string('a', 150),
            valorEstimado = 999_999_999_999.99m,
            probabilidade = 100m,
            etapaFunil = "ganho"
        };
        var zero = new { nomeClientePotencial = "Zero", valorEstimado = 0m, probabilidade = 0m, etapaFunil = "perdido" };

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/pipeline", UserRole.Master, c.AtorId, corpo)));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/pipeline", UserRole.Master, c.AtorId, zero)));
    }

    public static TheoryData<string, string> CorposInvalidos => new()
    {
        { "sem nome", """{ "etapaFunil": "lead" }""" },
        { "nome nulo", """{ "nomeClientePotencial": null, "etapaFunil": "lead" }""" },
        { "nome vazio", """{ "nomeClientePotencial": "  ", "etapaFunil": "lead" }""" },
        { "nome com 151 caracteres", $$"""{ "nomeClientePotencial": "{{new string('a', 151)}}", "etapaFunil": "lead" }""" },
        { "nome com controle", """{ "nomeClientePotencial": "Silva\u0000", "etapaFunil": "lead" }""" },
        { "nome com quebra de linha", """{ "nomeClientePotencial": "Silva\nSA", "etapaFunil": "lead" }""" },
        { "nome numerico", """{ "nomeClientePotencial": 123, "etapaFunil": "lead" }""" },
        { "sem etapa", """{ "nomeClientePotencial": "A" }""" },
        { "etapa nula", """{ "nomeClientePotencial": "A", "etapaFunil": null }""" },
        { "etapa vazia", """{ "nomeClientePotencial": "A", "etapaFunil": "  " }""" },
        { "etapa desconhecida", """{ "nomeClientePotencial": "A", "etapaFunil": "fechado" }""" },
        { "etapa antiga", """{ "nomeClientePotencial": "A", "etapaFunil": "Em Analise" }""" },
        { "etapa com acento", """{ "nomeClientePotencial": "A", "etapaFunil": "negociação" }""" },
        { "etapa numerica", """{ "nomeClientePotencial": "A", "etapaFunil": 1 }""" },
        { "valor negativo", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "valorEstimado": -0.01 }""" },
        { "valor acima do limite", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "valorEstimado": 1000000000000 }""" },
        { "valor com 3 casas", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "valorEstimado": 10.123 }""" },
        { "valor texto", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "valorEstimado": "abc" }""" },
        { "probabilidade negativa", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "probabilidade": -1 }""" },
        { "probabilidade acima de 100", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "probabilidade": 100.01 }""" },
        { "probabilidade com 3 casas", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "probabilidade": 10.125 }""" },
        { "probabilidade texto", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "probabilidade": "alta" }""" },
        { "json quebrado", """{ "nomeClientePotencial": "A" """ },
        { "corpo vazio", "" },
    };

    [Theory]
    [MemberData(nameof(CorposInvalidos))]
    public async Task Post_invalido_retorna_400_nunca_500_e_nao_grava(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Post, "/pipeline", c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Post_invalido_devolve_erros_por_campo_em_pascal_case()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(PedidoJson(HttpMethod.Post, "/pipeline", c,
            """{ "nomeClientePotencial": "", "valorEstimado": -5, "probabilidade": 101, "etapaFunil": "xyz" }"""));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var erros = json.RootElement.GetProperty("errors");
        Assert.True(erros.TryGetProperty("NomeClientePotencial", out _));
        Assert.True(erros.TryGetProperty("ValorEstimado", out _));
        Assert.True(erros.TryGetProperty("Probabilidade", out _));
        Assert.True(erros.TryGetProperty("EtapaFunil", out _));
    }

    [Fact]
    public async Task Post_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, "/pipeline", UserRole.Admin, Guid.NewGuid(),
            new { nomeClientePotencial = "Fantasma", etapaFunil = "lead" }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Listar, filtros e ordenacao ----------

    [Fact]
    public async Task Get_lista_simples_mais_recentes_primeiro_com_etapa_em_pascal()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/pipeline", UserRole.Master, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Array, json.RootElement.ValueKind); // lista simples, sem paginacao
        var itens = json.RootElement.EnumerateArray().ToList();
        Assert.Equal(["Casa Azul", "Reforma Silva", "Antigo SA"], itens.Select(e => e.GetProperty("nomeClientePotencial").GetString()).ToList());

        var silva = itens[1];
        Assert.Equal("Proposta", silva.GetProperty("etapaFunil").GetString());
        Assert.Equal(150000.50m, silva.GetProperty("valorEstimado").GetDecimal());
        Assert.Equal(60m, silva.GetProperty("probabilidade").GetDecimal());
        Assert.Equal(c.SilvaId, silva.GetProperty("id").GetGuid());
        Assert.True(silva.TryGetProperty("createdAt", out _));
        Assert.True(silva.TryGetProperty("updatedAt", out _));
        Assert.Equal("Lead", itens[0].GetProperty("etapaFunil").GetString());
        Assert.Equal(JsonValueKind.Null, itens[0].GetProperty("valorEstimado").ValueKind);
    }

    [Fact]
    public async Task Get_com_etapa_antiga_fora_da_lista_nao_quebra_e_devolve_o_texto_guardado()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"/pipeline/{c.AntigoId}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Em Analise", json.RootElement.GetProperty("etapaFunil").GetString());
    }

    [Theory]
    [InlineData("?busca=silva", "Reforma Silva")]
    [InlineData("?busca=CASA", "Casa Azul")]
    [InlineData("?busca=a", "Casa Azul,Reforma Silva,Antigo SA")]
    [InlineData("?busca=nao-existe", "")]
    [InlineData("?etapa=lead", "Casa Azul")]
    [InlineData("?etapa=proposta", "Reforma Silva")]
    [InlineData("?etapa=Proposta", "Reforma Silva")]
    [InlineData("?etapa=ganho", "")]
    [InlineData("?etapa=proposta&busca=casa", "")]
    [InlineData("?etapa=lead&busca=azul", "Casa Azul")]
    [InlineData("?busca=&etapa=", "Casa Azul,Reforma Silva,Antigo SA")]
    [InlineData("?busca=%20%20&etapa=%20", "Casa Azul,Reforma Silva,Antigo SA")]
    public async Task Get_aplica_filtros_de_busca_e_etapa(string query, string esperados)
    {
        var c = await CriarCenarioAsync();

        var nomes = await NomesAsync(c, query);

        var esperado = esperados.Length == 0 ? new List<string>() : esperados.Split(',').ToList();
        Assert.Equal(esperado, nomes);
    }

    [Theory]
    [InlineData("%")]
    [InlineData("_")]
    [InlineData("C_sa")]
    [InlineData("Ca%")]
    [InlineData(@"\")]
    public async Task Get_busca_trata_percentual_sublinhado_e_barra_como_texto_literal(string busca)
    {
        var c = await CriarCenarioAsync();

        var nomes = await NomesAsync(c, "?busca=" + Uri.EscapeDataString(busca));

        Assert.Empty(nomes);
    }

    [Fact]
    public async Task Get_busca_acha_curinga_literal_no_nome()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, "/pipeline", UserRole.Admin, c.AtorId,
            new { nomeClientePotencial = "100% Madeira_Dura", etapaFunil = "lead" }));

        Assert.Equal(["100% Madeira_Dura"], await NomesAsync(c, "?busca=" + Uri.EscapeDataString("100%")));
        Assert.Equal(["100% Madeira_Dura"], await NomesAsync(c, "?busca=" + Uri.EscapeDataString("a_D")));
    }

    [Theory]
    [InlineData("?etapa=fechado")]
    [InlineData("?etapa=Em%20Analise")]
    [InlineData("?etapa=1")]
    [InlineData("?etapa=negocia%C3%A7%C3%A3o")]
    public async Task Get_com_etapa_invalida_retorna_400_nunca_500(string query)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, "/pipeline" + query, UserRole.Admin, c.AtorId)));
    }

    [Fact]
    public async Task Get_com_busca_longa_demais_retorna_400()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, "/pipeline?busca=" + new string('a', 151), UserRole.Admin, c.AtorId)));
    }

    // ---------- Detalhe ----------

    [Fact]
    public async Task Get_por_id_retorna_200()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"/pipeline/{c.SilvaId}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Reforma Silva", json.RootElement.GetProperty("nomeClientePotencial").GetString());
        Assert.Equal("Proposta", json.RootElement.GetProperty("etapaFunil").GetString());
        Assert.Equal(c.SilvaId, json.RootElement.GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task Get_por_id_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"/pipeline/{Guid.NewGuid()}", UserRole.Admin, c.AtorId)));
    }

    // ---------- Atualizar (inclui mover entre etapas) ----------

    [Fact]
    public async Task Put_substitui_os_campos_audita_e_devolve_200()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"/pipeline/{c.SilvaId}", UserRole.Admin, c.AtorId,
            new { nomeClientePotencial = "  Reforma Silva Ltda  ", valorEstimado = 200000m, etapaFunil = "negociacao" }));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Reforma Silva Ltda", json.RootElement.GetProperty("nomeClientePotencial").GetString());
        Assert.Equal("Negociacao", json.RootElement.GetProperty("etapaFunil").GetString());

        var silva = c.Pipeline.Itens.Single(p => p.Id == c.SilvaId);
        Assert.Null(silva.Probabilidade); // substituicao completa: omitido = sem valor
        Assert.Equal(200000m, silva.ValorEstimado);
        Assert.Equal("negociacao", silva.EtapaFunil);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("pipeline_atualizado", log.Acao);
        Assert.Equal("pipeline", log.Entidade);
        Assert.Equal(c.SilvaId, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
        Assert.Equal(3, c.Pipeline.Itens.Count);
    }

    [Theory]
    [InlineData("lead", "contato")]
    [InlineData("contato", "proposta")]
    [InlineData("proposta", "lead")]   // voltar etapa e permitido
    [InlineData("proposta", "perdido")]
    [InlineData("proposta", "ganho")]
    [InlineData("proposta", "proposta")]
    public async Task Put_move_entre_quaisquer_etapas_sem_409(string de, string para)
    {
        var c = await CriarCenarioAsync();
        var item = c.Pipeline.Itens.Single(p => p.Id == c.SilvaId);
        item.EtapaFunil = de;

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"/pipeline/{c.SilvaId}", UserRole.Admin, c.AtorId,
            new { nomeClientePotencial = "Reforma Silva", etapaFunil = para }));

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(para, c.Pipeline.Itens.Single(p => p.Id == c.SilvaId).EtapaFunil);
    }

    [Fact]
    public async Task Put_corrige_item_antigo_com_etapa_fora_da_lista()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"/pipeline/{c.AntigoId}", UserRole.Admin, c.AtorId,
            new { nomeClientePotencial = "Antigo SA", etapaFunil = "contato" }));

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal("contato", c.Pipeline.Itens.Single(p => p.Id == c.AntigoId).EtapaFunil);
    }

    [Fact]
    public async Task Put_inexistente_retorna_404_mesmo_com_corpo_invalido()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"/pipeline/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { nomeClientePotencial = "X", etapaFunil = "lead" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"/pipeline/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { nomeClientePotencial = "" })));
        // JSON quebrado ou tipo errado e recusado (400) ja no binding, antes do handler checar o 404.

        AssertNadaMudou(c);
    }

    public static TheoryData<string, string> CorposPutInvalidos => new()
    {
        { "sem etapa", """{ "nomeClientePotencial": "Reforma Silva" }""" },
        { "etapa desconhecida", """{ "nomeClientePotencial": "Reforma Silva", "etapaFunil": "fechado" }""" },
        { "etapa nula", """{ "nomeClientePotencial": "Reforma Silva", "etapaFunil": null }""" },
        { "sem nome", """{ "etapaFunil": "lead" }""" },
        { "nome vazio", """{ "nomeClientePotencial": "", "etapaFunil": "lead" }""" },
        { "nome com 151 caracteres", $$"""{ "nomeClientePotencial": "{{new string('a', 151)}}", "etapaFunil": "lead" }""" },
        { "nome com controle", """{ "nomeClientePotencial": "a\tb", "etapaFunil": "lead" }""" },
        { "valor negativo", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "valorEstimado": -1 }""" },
        { "valor acima do limite", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "valorEstimado": 1000000000000.00 }""" },
        { "valor com 3 casas", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "valorEstimado": 0.001 }""" },
        { "probabilidade acima de 100", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "probabilidade": 150 }""" },
        { "probabilidade negativa", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "probabilidade": -0.5 }""" },
        { "probabilidade texto", """{ "nomeClientePotencial": "A", "etapaFunil": "lead", "probabilidade": "x" }""" },
        { "json quebrado", """{ "nomeClientePotencial": """ },
    };

    [Theory]
    [MemberData(nameof(CorposPutInvalidos))]
    public async Task Put_invalido_retorna_400_nunca_500_e_nao_altera(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Put, $"/pipeline/{c.SilvaId}", c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"/pipeline/{c.SilvaId}", UserRole.Master, Guid.NewGuid(),
            new { nomeClientePotencial = "Fantasma", etapaFunil = "ganho" }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Remover ----------

    [Fact]
    public async Task Delete_retorna_204_audita_e_repetir_retorna_404()
    {
        var c = await CriarCenarioAsync();
        var rota = $"/pipeline/{c.SilvaId}";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));

        Assert.DoesNotContain(c.Pipeline.Itens, p => p.Id == c.SilvaId);
        Assert.Equal(2, c.Pipeline.Itens.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("pipeline_removido", log.Acao);
        Assert.Equal("pipeline", log.Entidade);
        Assert.Equal(c.SilvaId, log.EntidadeId);
        Assert.Null(log.Detalhes);

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));
        Assert.Single(c.Logs.Logs);
    }

    [Fact]
    public async Task Delete_inexistente_retorna_404_e_nao_audita()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"/pipeline/{Guid.NewGuid()}", UserRole.Master, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Delete_com_token_de_usuario_inexistente_retorna_401_e_nao_remove()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Delete, $"/pipeline/{c.SilvaId}", UserRole.Admin, Guid.NewGuid()));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Auditoria sem dado do cliente potencial ----------

    [Fact]
    public async Task Auditoria_nunca_leva_nome_valor_nem_probabilidade()
    {
        var c = await CriarCenarioAsync();

        await EnviarAsync(c, Pedido(HttpMethod.Post, "/pipeline", UserRole.Admin, c.AtorId,
            new { nomeClientePotencial = "Segredo Ltda", valorEstimado = 777777.77m, probabilidade = 55.5m, etapaFunil = "lead" }));
        await EnviarAsync(c, Pedido(HttpMethod.Put, $"/pipeline/{c.SilvaId}", UserRole.Admin, c.AtorId,
            new { nomeClientePotencial = "Outro Nome", valorEstimado = 888888.88m, probabilidade = 99.9m, etapaFunil = "ganho" }));
        await EnviarAsync(c, Pedido(HttpMethod.Delete, $"/pipeline/{c.AzulId}", UserRole.Admin, c.AtorId));

        Assert.Equal(
            ["pipeline_criado", "pipeline_atualizado", "pipeline_removido"],
            c.Logs.Logs.Select(l => l.Acao).ToList());
        Assert.All(c.Logs.Logs, l =>
        {
            Assert.Null(l.Detalhes);
            var tudo = $"{l.Acao}|{l.Entidade}|{l.Detalhes}";
            foreach (var sensivel in new[] { "Segredo", "777777", "55.5", "Outro", "888888", "99.9", "Silva", "150000", "Casa Azul", "ganho" })
            {
                Assert.DoesNotContain(sensivel, tudo, StringComparison.OrdinalIgnoreCase);
            }
        });
    }
}
