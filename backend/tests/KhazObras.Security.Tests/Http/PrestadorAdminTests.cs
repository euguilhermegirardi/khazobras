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
/// Modulo Prestadores (SPEC secoes 6 item 17 e 9), POR OBRA: pipeline HTTP real com repositorios em memoria.
/// Ordem em todas as rotas: obra (404) -> acesso (403) -> prestador DESTA obra (404) -> corpo (400) -> escrita.
/// Politica AdminOrMaster (401 sem token, 403 Client), IDOR entre obras (404 e nada muda), feliz de cada rota,
/// 400 por validacao (e JSON/tipo malformado, nunca 500), busca/ordenacao, auditoria so com o id e ator
/// inexistente = 401 sem gravar. As rotas planas antigas (POST /prestadores, GET /prestadores/{id}) nao existem mais.
///
/// Nao existe teste de "Admin sem acesso a obra": o modelo de acesso (ObraAccessService) libera toda obra existente
/// para Admin e Master; o 403 vem da politica AdminOrMaster (Client). Se esse modelo mudar, estes testes devem ganhar o caso.
/// </summary>
public sealed class PrestadorAdminTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public PrestadorAdminTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(
        HttpClient Client,
        FakePrestadorRepository Prestadores,
        FakeLogAuditoriaRepository Logs,
        Guid AtorId,
        Guid ClienteId,
        Guid ObraAId,
        Guid ObraBId,
        Guid CarlosId,
        Guid AnaId,
        Guid BiaId);

    /// <summary>
    /// Obra A: "Carlos Pedreiro" (Pedreiro, 15000.50) e "Ana Eletricista" (Eletricista, sem valor).
    /// Obra B: "Bia Pintora" (Pintora, 8000). Admin sem vinculo a nenhuma obra; Client vinculado a obra A.
    /// </summary>
    private async Task<Cenario> CriarCenarioAsync()
    {
        var prestadores = new FakePrestadorRepository();
        var logs = new FakeLogAuditoriaRepository();
        var obras = new FakeObraRepository();
        var vinculos = new FakeUserObraRepository();
        var usuarios = new FakeUserRepository();

        var obraAId = Guid.NewGuid();
        var obraBId = Guid.NewGuid();
        await obras.CreateAsync(new Obra { Id = obraAId, Nome = "Obra A", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });
        await obras.CreateAsync(new Obra { Id = obraBId, Nome = "Obra B", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });

        var carlosId = Guid.NewGuid();
        var anaId = Guid.NewGuid();
        var biaId = Guid.NewGuid();
        prestadores.Semear(Novo(carlosId, obraAId, "Carlos Pedreiro", "Pedreiro", 15000.50m));
        prestadores.Semear(Novo(anaId, obraAId, "Ana Eletricista", "Eletricista", null));
        prestadores.Semear(Novo(biaId, obraBId, "Bia Pintora", "Pintora", 8000m));

        var atorId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(atorId, "ator@example.com", UserRole.Admin));
        var clienteId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(clienteId, "cliente@example.com", UserRole.Client));
        await vinculos.LinkAsync(clienteId, obraAId);

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IPrestadorRepository>(prestadores);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<IUserRepository>(usuarios);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, prestadores, logs, atorId, clienteId, obraAId, obraBId, carlosId, anaId, biaId);
    }

    private static Prestador Novo(Guid id, Guid obraId, string nome, string? funcao, decimal? valor) => new()
    {
        Id = id,
        ObraId = obraId,
        Nome = nome,
        Funcao = funcao,
        ValorContrato = valor,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

    private static User NovoUsuario(Guid id, string email, UserRole role) => new()
    {
        Id = id,
        Name = "Usuario",
        Email = email,
        PasswordHash = "x",
        Role = role,
        IsActive = true,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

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

    private static string Base(Guid obraId) => $"/obras/{obraId}/prestadores";

    private static async Task<List<string?>> NomesAsync(Cenario c, Guid obraId, string query = "")
    {
        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(obraId) + query, UserRole.Admin, c.AtorId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToList();
    }

    private static void AssertNadaMudou(Cenario c)
    {
        Assert.Equal(0, c.Prestadores.Gravacoes);
        Assert.Equal(3, c.Prestadores.Prestadores.Count);
        var carlos = c.Prestadores.Prestadores.Single(p => p.Id == c.CarlosId);
        Assert.Equal("Carlos Pedreiro", carlos.Nome);
        Assert.Equal("Pedreiro", carlos.Funcao);
        Assert.Equal(15000.50m, carlos.ValorContrato);
        Assert.Equal(c.ObraAId, carlos.ObraId);
        var ana = c.Prestadores.Prestadores.Single(p => p.Id == c.AnaId);
        Assert.Equal("Ana Eletricista", ana.Nome);
        Assert.Null(ana.ValorContrato);
        var bia = c.Prestadores.Prestadores.Single(p => p.Id == c.BiaId);
        Assert.Equal("Bia Pintora", bia.Nome);
        Assert.Equal(8000m, bia.ValorContrato);
        Assert.Equal(c.ObraBId, bia.ObraId);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- 401 / 403 em TODAS as rotas ----------

    /// <summary>As cinco rotas contra a obra A e o prestador Carlos (da obra A).</summary>
    private static HttpRequestMessage Rota(string nome, Cenario c, UserRole? role) => nome switch
    {
        "GET lista" => Pedido(HttpMethod.Get, Base(c.ObraAId), role, c.AtorId),
        "GET detalhe" => Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.CarlosId}", role, c.AtorId),
        "POST" => Pedido(HttpMethod.Post, Base(c.ObraAId), role, c.AtorId, new { nome = "Novo" }),
        "PUT" => Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CarlosId}", role, c.AtorId, new { nome = "Alterado" }),
        "DELETE" => Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.CarlosId}", role, c.AtorId),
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
    public async Task Cliente_ate_da_propria_obra_recebe_403_sem_corpo_e_nada_muda(string rota)
    {
        var c = await CriarCenarioAsync();

        // Token de Client (a politica AdminOrMaster decide pelo perfil; o vinculo a obra A nao abre a rota).
        using var response = await c.Client.SendAsync(Rota(rota, c, UserRole.Client));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var corpo = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Carlos", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("15000", corpo);
        AssertNadaMudou(c);
    }

    [Theory]
    [InlineData("GET lista")]
    [InlineData("GET detalhe")]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public async Task Admin_e_master_passam_em_toda_obra_existente(string rota)
    {
        // ObraAccessService: Admin e Master tem acesso a toda obra (sem vinculo). Controle positivo do 403 acima.
        foreach (var role in new[] { UserRole.Admin, UserRole.Master })
        {
            var c = await CriarCenarioAsync();

            var status = await EnviarAsync(c, Rota(rota, c, role));

            Assert.True((int)status is >= 200 and < 300, $"{rota} como {role}: veio {(int)status}");
        }
    }

    // ---------- Obra inexistente: 404 ANTES de tudo (inclusive do corpo) ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Obra_inexistente_retorna_404_em_todas_as_rotas_mesmo_com_corpo_invalido(UserRole role)
    {
        var c = await CriarCenarioAsync();
        var obra = Guid.NewGuid();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(obra), role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(obra)}/{c.CarlosId}", role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(obra), role, c.AtorId, new { nome = "" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(obra)}/{c.CarlosId}", role, c.AtorId, new { nome = "" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(obra)}/{c.CarlosId}", role, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Cliente_em_obra_inexistente_recebe_403_pela_politica_sem_revelar_a_obra()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(Guid.NewGuid()), UserRole.Client, c.ClienteId)));
    }

    // ---------- IDOR: prestador de OUTRA obra ----------

    [Fact]
    public async Task Get_de_prestador_de_outra_obra_retorna_404()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.BiaId}", UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraBId)}/{c.CarlosId}", UserRole.Master, c.AtorId)));
    }

    [Fact]
    public async Task Put_de_prestador_de_outra_obra_retorna_404_mesmo_com_corpo_invalido_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.BiaId}", UserRole.Admin, c.AtorId, new { nome = "Invadido", valorContrato = 1 })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.BiaId}", UserRole.Admin, c.AtorId, new { nome = "" })));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Delete_de_prestador_de_outra_obra_retorna_404_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.BiaId}", UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraBId)}/{c.CarlosId}", UserRole.Master, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Lista_de_uma_obra_nunca_traz_prestador_de_outra()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(["Ana Eletricista", "Carlos Pedreiro"], await NomesAsync(c, c.ObraAId));
        Assert.Equal(["Bia Pintora"], await NomesAsync(c, c.ObraBId));
        // A busca tambem respeita a obra.
        Assert.Empty(await NomesAsync(c, c.ObraAId, "?busca=Bia"));
    }

    // ---------- Rotas planas antigas removidas ----------

    [Fact]
    public async Task Rotas_planas_antigas_nao_existem_mais()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, "/prestadores", UserRole.Admin, c.AtorId, new { obraId = c.ObraAId, nome = "Legado" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"/prestadores/{c.CarlosId}", UserRole.Admin, c.AtorId)));
        AssertNadaMudou(c);
    }

    // ---------- Criar ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Post_retorna_201_com_location_aninhado_aparado_e_audita_so_o_id(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), role, c.AtorId,
            new { nome = "  Davi Encanador  ", funcao = " Encanador ", valorContrato = 1234.56m }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var raiz = json.RootElement;
        var id = raiz.GetProperty("id").GetGuid();
        Assert.Equal($"{Base(c.ObraAId)}/{id}", response.Headers.Location!.OriginalString);
        Assert.Equal(c.ObraAId, raiz.GetProperty("obraId").GetGuid());
        Assert.Equal("Davi Encanador", raiz.GetProperty("nome").GetString());
        Assert.Equal("Encanador", raiz.GetProperty("funcao").GetString());
        Assert.Equal(1234.56m, raiz.GetProperty("valorContrato").GetDecimal());
        Assert.True(raiz.TryGetProperty("createdAt", out _));
        Assert.True(raiz.TryGetProperty("updatedAt", out _));

        Assert.Equal(4, c.Prestadores.Prestadores.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("prestador_criado", log.Acao);
        Assert.Equal("prestador", log.Entidade);
        Assert.Equal(id, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Post_ignora_obraId_do_corpo_e_usa_a_da_rota()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId,
            new { obraId = c.ObraBId, nome = "Eva" }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var eva = c.Prestadores.Prestadores.Single(p => p.Nome == "Eva");
        Assert.Equal(c.ObraAId, eva.ObraId);
    }

    [Fact]
    public async Task Post_aceita_so_o_nome_e_vazios_viram_nulos_e_valor_zero_e_limite()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "So nome" })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "Vazios", funcao = "   " })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "Zero", valorContrato = 0 })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "Maximo", valorContrato = 999999999999.99m })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId,
            new { nome = new string('a', 150), funcao = new string('b', 100) })));

        var soNome = c.Prestadores.Prestadores.Single(p => p.Nome == "So nome");
        Assert.Null(soNome.Funcao);
        Assert.Null(soNome.ValorContrato);
        Assert.Null(c.Prestadores.Prestadores.Single(p => p.Nome == "Vazios").Funcao);
        Assert.Equal(0m, c.Prestadores.Prestadores.Single(p => p.Nome == "Zero").ValorContrato);
        Assert.Equal(999999999999.99m, c.Prestadores.Prestadores.Single(p => p.Nome == "Maximo").ValorContrato);
    }

    public static TheoryData<string, string> CorposInvalidos => new()
    {
        { "sem nome", """{ "funcao": "Pedreiro" }""" },
        { "nome nulo", """{ "nome": null }""" },
        { "nome vazio", """{ "nome": "  " }""" },
        { "nome com 151 caracteres", $$"""{ "nome": "{{new string('a', 151)}}" }""" },
        { "nome com controle", """{ "nome": "Carlos\u0000" }""" },
        { "funcao com 101 caracteres", $$"""{ "nome": "A", "funcao": "{{new string('a', 101)}}" }""" },
        { "funcao com controle", """{ "nome": "A", "funcao": "a\r\nb" }""" },
        { "valor negativo", """{ "nome": "A", "valorContrato": -0.01 }""" },
        { "valor acima do limite", """{ "nome": "A", "valorContrato": 1000000000000.00 }""" },
        { "valor com 3 casas", """{ "nome": "A", "valorContrato": 10.005 }""" },
        { "valor texto", """{ "nome": "A", "valorContrato": "abc" }""" },
        { "valor absurdo", """{ "nome": "A", "valorContrato": 1e300 }""" },
        { "nome numerico", """{ "nome": 123 }""" },
        { "json quebrado", """{ "nome": "A" """ },
        { "corpo vazio", "" },
    };

    [Theory]
    [MemberData(nameof(CorposInvalidos))]
    public async Task Post_invalido_retorna_400_nunca_500_e_nao_grava(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Post, Base(c.ObraAId), c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Post_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, Guid.NewGuid(), new { nome = "Fantasma" }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Listar, busca e ordenacao ----------

    [Fact]
    public async Task Get_lista_ordenada_por_nome_com_todos_os_campos_sem_paginacao()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "Zeca" }));
        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "Abel" }));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId), UserRole.Master, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Array, json.RootElement.ValueKind);
        var nomes = json.RootElement.EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToList();
        Assert.Equal(["Abel", "Ana Eletricista", "Carlos Pedreiro", "Zeca"], nomes);
        var carlos = json.RootElement.EnumerateArray().Single(e => e.GetProperty("nome").GetString() == "Carlos Pedreiro");
        Assert.Equal("Pedreiro", carlos.GetProperty("funcao").GetString());
        Assert.Equal(15000.50m, carlos.GetProperty("valorContrato").GetDecimal());
        Assert.Equal(c.ObraAId, carlos.GetProperty("obraId").GetGuid());
        var ana = json.RootElement.EnumerateArray().Single(e => e.GetProperty("nome").GetString() == "Ana Eletricista");
        Assert.Equal(JsonValueKind.Null, ana.GetProperty("valorContrato").ValueKind);
    }

    [Fact]
    public async Task Get_lista_de_obra_sem_prestadores_retorna_array_vazio()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraBId)}/{c.BiaId}", UserRole.Admin, c.AtorId));

        Assert.Empty(await NomesAsync(c, c.ObraBId));
    }

    [Theory]
    [InlineData("?busca=carlos", "Carlos Pedreiro")]
    [InlineData("?busca=ELETRICISTA", "Ana Eletricista")]
    [InlineData("?busca=pedreiro", "Carlos Pedreiro")]
    [InlineData("?busca=e", "Ana Eletricista,Carlos Pedreiro")]
    [InlineData("?busca=nao-existe", "")]
    [InlineData("?busca=", "Ana Eletricista,Carlos Pedreiro")]
    [InlineData("?busca=%20%20", "Ana Eletricista,Carlos Pedreiro")]
    public async Task Get_aplica_busca_em_nome_e_funcao(string query, string esperados)
    {
        var c = await CriarCenarioAsync();

        var nomes = await NomesAsync(c, c.ObraAId, query);

        var esperado = esperados.Length == 0 ? new List<string>() : esperados.Split(',').ToList();
        Assert.Equal(esperado, nomes);
    }

    [Theory]
    [InlineData("%")]
    [InlineData("_")]
    [InlineData("C_rlos")]
    [InlineData("Car%")]
    public async Task Get_busca_trata_percentual_e_sublinhado_como_texto_literal(string busca)
    {
        var c = await CriarCenarioAsync();

        Assert.Empty(await NomesAsync(c, c.ObraAId, "?busca=" + Uri.EscapeDataString(busca)));
    }

    [Fact]
    public async Task Get_busca_acha_percentual_literal_no_nome()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "100% Pisos_Duros" }));

        Assert.Equal(["100% Pisos_Duros"], await NomesAsync(c, c.ObraAId, "?busca=" + Uri.EscapeDataString("100%")));
        Assert.Equal(["100% Pisos_Duros"], await NomesAsync(c, c.ObraAId, "?busca=" + Uri.EscapeDataString("s_D")));
    }

    [Fact]
    public async Task Get_com_busca_longa_demais_retorna_400_so_depois_do_acesso()
    {
        var c = await CriarCenarioAsync();
        var longa = "?busca=" + new string('a', 151);

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraAId) + longa, UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(Guid.NewGuid()) + longa, UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(c.ObraAId) + longa, UserRole.Client, c.ClienteId)));
    }

    // ---------- Detalhe ----------

    [Fact]
    public async Task Get_por_id_retorna_200_com_o_registro()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.CarlosId}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(c.CarlosId, json.RootElement.GetProperty("id").GetGuid());
        Assert.Equal(c.ObraAId, json.RootElement.GetProperty("obraId").GetGuid());
        Assert.Equal("Carlos Pedreiro", json.RootElement.GetProperty("nome").GetString());
        Assert.Equal("Pedreiro", json.RootElement.GetProperty("funcao").GetString());
        Assert.Equal(15000.50m, json.RootElement.GetProperty("valorContrato").GetDecimal());
    }

    [Fact]
    public async Task Get_por_id_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId)));
    }

    // ---------- Atualizar ----------

    [Fact]
    public async Task Put_substitui_os_campos_audita_e_devolve_200()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CarlosId}", UserRole.Admin, c.AtorId,
            new { nome = "  Carlos Mestre de Obras  ", valorContrato = 20000m }));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Carlos Mestre de Obras", json.RootElement.GetProperty("nome").GetString());
        Assert.Equal(20000m, json.RootElement.GetProperty("valorContrato").GetDecimal());
        Assert.Equal(c.ObraAId, json.RootElement.GetProperty("obraId").GetGuid());

        var carlos = c.Prestadores.Prestadores.Single(p => p.Id == c.CarlosId);
        Assert.Null(carlos.Funcao); // substituicao completa: omitido = sem valor
        Assert.Equal(c.ObraAId, carlos.ObraId);
        Assert.Equal(3, c.Prestadores.Prestadores.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("prestador_atualizado", log.Acao);
        Assert.Equal("prestador", log.Entidade);
        Assert.Equal(c.CarlosId, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
        // Os outros prestadores nao foram tocados.
        Assert.Equal("Bia Pintora", c.Prestadores.Prestadores.Single(p => p.Id == c.BiaId).Nome);
        Assert.Equal("Ana Eletricista", c.Prestadores.Prestadores.Single(p => p.Id == c.AnaId).Nome);
    }

    [Fact]
    public async Task Put_pode_zerar_o_valor_e_a_funcao_omitindo_os_campos()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CarlosId}", UserRole.Master, c.AtorId, new { nome = "Carlos Pedreiro" })));

        var carlos = c.Prestadores.Prestadores.Single(p => p.Id == c.CarlosId);
        Assert.Null(carlos.Funcao);
        Assert.Null(carlos.ValorContrato);
    }

    [Fact]
    public async Task Put_inexistente_retorna_404_mesmo_com_corpo_invalido()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { nome = "X" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { nome = "" })));
        // JSON quebrado ou tipo errado e recusado (400) ja no binding, antes do handler checar o 404.

        AssertNadaMudou(c);
    }

    public static TheoryData<string, string> CorposPutInvalidos => new()
    {
        { "sem nome", """{ "funcao": "Pedreiro" }""" },
        { "nome vazio", """{ "nome": "" }""" },
        { "nome com 151 caracteres", $$"""{ "nome": "{{new string('a', 151)}}" }""" },
        { "nome com controle", """{ "nome": "a\tb" }""" },
        { "funcao com 101 caracteres", $$"""{ "nome": "A", "funcao": "{{new string('a', 101)}}" }""" },
        { "valor negativo", """{ "nome": "A", "valorContrato": -1 }""" },
        { "valor acima do limite", """{ "nome": "A", "valorContrato": 1000000000000 }""" },
        { "valor com 3 casas", """{ "nome": "A", "valorContrato": 1.234 }""" },
        { "valor texto", """{ "nome": "A", "valorContrato": "abc" }""" },
        { "json quebrado", """{ "nome": """ },
    };

    [Theory]
    [MemberData(nameof(CorposPutInvalidos))]
    public async Task Put_invalido_retorna_400_nunca_500_e_nao_altera(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CarlosId}", c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CarlosId}", UserRole.Master, Guid.NewGuid(), new { nome = "Fantasma" }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Remover ----------

    [Fact]
    public async Task Delete_retorna_204_audita_e_repetir_retorna_404()
    {
        var c = await CriarCenarioAsync();
        var rota = $"{Base(c.ObraAId)}/{c.CarlosId}";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));

        Assert.DoesNotContain(c.Prestadores.Prestadores, p => p.Id == c.CarlosId);
        Assert.Equal(2, c.Prestadores.Prestadores.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("prestador_removido", log.Acao);
        Assert.Equal("prestador", log.Entidade);
        Assert.Equal(c.CarlosId, log.EntidadeId);
        Assert.Null(log.Detalhes);

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));
        Assert.Single(c.Logs.Logs);
    }

    [Fact]
    public async Task Delete_inexistente_retorna_404_e_nao_audita()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Master, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Delete_com_token_de_usuario_inexistente_retorna_401_e_nao_remove()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.CarlosId}", UserRole.Admin, Guid.NewGuid()));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Auditoria sem dado pessoal ----------

    [Fact]
    public async Task Auditoria_nunca_leva_nome_funcao_nem_valor()
    {
        var c = await CriarCenarioAsync();

        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId,
            new { nome = "Segredo Silva", funcao = "Sigilo", valorContrato = 77777.77m }));
        await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CarlosId}", UserRole.Admin, c.AtorId,
            new { nome = "Outro Nome", funcao = "Outra", valorContrato = 55555.55m }));
        await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.AnaId}", UserRole.Admin, c.AtorId));

        Assert.Equal(["prestador_criado", "prestador_atualizado", "prestador_removido"], c.Logs.Logs.Select(l => l.Acao).ToList());
        Assert.All(c.Logs.Logs, l =>
        {
            Assert.Null(l.Detalhes);
            var tudo = $"{l.Acao}|{l.Entidade}|{l.Detalhes}";
            foreach (var pessoal in new[] { "Segredo", "Sigilo", "77777", "Outro", "55555", "Carlos", "Pedreiro", "15000", "Ana", "Eletricista" })
            {
                Assert.DoesNotContain(pessoal, tudo, StringComparison.OrdinalIgnoreCase);
            }
        });
    }
}
