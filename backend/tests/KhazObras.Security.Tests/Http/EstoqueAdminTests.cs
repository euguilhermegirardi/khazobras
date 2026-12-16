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
/// Modulo Estoque (SPEC secoes 6 item 16 e 9), POR OBRA: pipeline HTTP real com repositorios em memoria.
/// Ordem em todas as rotas: obra (404) -> acesso (403) -> item DESTA obra (404) -> corpo (400) -> saldo/vinculos (409) -> escrita.
/// Politica AdminOrMaster (401 sem token, 403 Client), IDOR entre obras (404 e nada muda), feliz de cada rota, 400 por
/// validacao (e JSON/tipo malformado, nunca 500), busca/ordenacao, saldo (entrada soma, saida subtrai, nunca negativo),
/// remocao recusada com historico, auditoria so com ids/numeros e ator inexistente = 401 sem gravar.
/// As rotas planas antigas (POST /estoque/itens e POST /estoque/itens/{id}/movimentacoes) nao existem mais.
///
/// Nao existe teste de "Admin sem acesso a obra": o modelo de acesso (ObraAccessService) libera toda obra existente
/// para Admin e Master; o 403 vem da politica AdminOrMaster (Client). Se esse modelo mudar, estes testes devem ganhar o caso.
/// A atomicidade real (UPDATE com guarda e transacao) mora no SQL do repositorio e nao e exercitada aqui (sem banco).
/// </summary>
public sealed class EstoqueAdminTests : IClassFixture<ApiFactory>
{
    private const string DataPassada = "2025-06-15";

    private readonly ApiFactory _factory;

    public EstoqueAdminTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(
        HttpClient Client,
        FakeEstoqueRepository Estoque,
        FakeLogAuditoriaRepository Logs,
        Guid AtorId,
        Guid ClienteId,
        Guid ObraAId,
        Guid ObraBId,
        Guid CimentoId,
        Guid AreiaId,
        Guid TijoloId);

    /// <summary>
    /// Obra A: "Cimento" (saco, saldo 100, com 1 movimentacao de entrada) e "Areia" (m3, saldo 0, sem movimentacoes).
    /// Obra B: "Tijolo" (un, saldo 50, com 1 movimentacao). Admin sem vinculo a nenhuma obra; Client vinculado a obra A.
    /// </summary>
    private async Task<Cenario> CriarCenarioAsync()
    {
        var estoque = new FakeEstoqueRepository();
        var logs = new FakeLogAuditoriaRepository();
        var obras = new FakeObraRepository();
        var vinculos = new FakeUserObraRepository();
        var usuarios = new FakeUserRepository();

        var obraAId = Guid.NewGuid();
        var obraBId = Guid.NewGuid();
        await obras.CreateAsync(new Obra { Id = obraAId, Nome = "Obra A", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });
        await obras.CreateAsync(new Obra { Id = obraBId, Nome = "Obra B", CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });

        var cimentoId = Guid.NewGuid();
        var areiaId = Guid.NewGuid();
        var tijoloId = Guid.NewGuid();
        estoque.Semear(NovoItem(cimentoId, obraAId, "Cimento", "saco", 100m));
        estoque.Semear(NovoItem(areiaId, obraAId, "Areia", "m3", 0m));
        estoque.Semear(NovoItem(tijoloId, obraBId, "Tijolo", "un", 50m));
        estoque.SemearMovimentacao(NovaMovimentacao(cimentoId, "entrada", 100m, new DateOnly(2025, 1, 10)));
        estoque.SemearMovimentacao(NovaMovimentacao(tijoloId, "entrada", 50m, new DateOnly(2025, 1, 10)));

        var atorId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(atorId, "ator@example.com", UserRole.Admin));
        var clienteId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(clienteId, "cliente@example.com", UserRole.Client));
        await vinculos.LinkAsync(clienteId, obraAId);

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IEstoqueRepository>(estoque);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<IUserRepository>(usuarios);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, estoque, logs, atorId, clienteId, obraAId, obraBId, cimentoId, areiaId, tijoloId);
    }

    private static EstoqueItem NovoItem(Guid id, Guid obraId, string nome, string unidade, decimal saldo) => new()
    {
        Id = id,
        ObraId = obraId,
        Nome = nome,
        Unidade = unidade,
        QuantidadeAtual = saldo,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

    private static EstoqueMovimentacao NovaMovimentacao(Guid itemId, string tipo, decimal quantidade, DateOnly data) => new()
    {
        Id = Guid.NewGuid(),
        ItemId = itemId,
        Tipo = tipo,
        Quantidade = quantidade,
        Data = data,
        CreatedAt = DateTime.UtcNow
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

    private static string Base(Guid obraId) => $"/obras/{obraId}/estoque/itens";

    private static string Movs(Guid obraId, Guid itemId) => $"{Base(obraId)}/{itemId}/movimentacoes";

    private static object Mov(string tipo, decimal quantidade, string data = DataPassada) => new { tipo, quantidade, data };

    private static async Task<List<string?>> NomesAsync(Cenario c, Guid obraId, string query = "")
    {
        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(obraId) + query, UserRole.Admin, c.AtorId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToList();
    }

    private static decimal Saldo(Cenario c, Guid itemId) => c.Estoque.Itens.Single(i => i.Id == itemId).QuantidadeAtual;

    private static void AssertNadaMudou(Cenario c)
    {
        Assert.Equal(0, c.Estoque.Gravacoes);
        Assert.Equal(3, c.Estoque.Itens.Count);
        var cimento = c.Estoque.Itens.Single(i => i.Id == c.CimentoId);
        Assert.Equal("Cimento", cimento.Nome);
        Assert.Equal("saco", cimento.Unidade);
        Assert.Equal(100m, cimento.QuantidadeAtual);
        Assert.Equal(c.ObraAId, cimento.ObraId);
        var areia = c.Estoque.Itens.Single(i => i.Id == c.AreiaId);
        Assert.Equal("Areia", areia.Nome);
        Assert.Equal(0m, areia.QuantidadeAtual);
        var tijolo = c.Estoque.Itens.Single(i => i.Id == c.TijoloId);
        Assert.Equal("Tijolo", tijolo.Nome);
        Assert.Equal(50m, tijolo.QuantidadeAtual);
        Assert.Equal(c.ObraBId, tijolo.ObraId);
        Assert.Equal(2, c.Estoque.Movimentacoes.Count);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- 401 / 403 em TODAS as rotas ----------

    /// <summary>As sete rotas contra a obra A (DELETE mira a Areia, que nao tem historico; as demais, o Cimento).</summary>
    private static HttpRequestMessage Rota(string nome, Cenario c, UserRole? role) => nome switch
    {
        "GET lista" => Pedido(HttpMethod.Get, Base(c.ObraAId), role, c.AtorId),
        "GET detalhe" => Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.CimentoId}", role, c.AtorId),
        "POST item" => Pedido(HttpMethod.Post, Base(c.ObraAId), role, c.AtorId, new { nome = "Novo", unidade = "un" }),
        "PUT item" => Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CimentoId}", role, c.AtorId, new { nome = "Alterado", unidade = "kg" }),
        "DELETE item" => Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.AreiaId}", role, c.AtorId),
        "GET movimentacoes" => Pedido(HttpMethod.Get, Movs(c.ObraAId, c.CimentoId), role, c.AtorId),
        "POST movimentacao" => Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), role, c.AtorId, Mov("entrada", 5m)),
        _ => throw new ArgumentOutOfRangeException(nameof(nome))
    };

    [Theory]
    [InlineData("GET lista")]
    [InlineData("GET detalhe")]
    [InlineData("POST item")]
    [InlineData("PUT item")]
    [InlineData("DELETE item")]
    [InlineData("GET movimentacoes")]
    [InlineData("POST movimentacao")]
    public async Task Sem_token_retorna_401_e_nada_muda(string rota)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Rota(rota, c, role: null)));

        AssertNadaMudou(c);
    }

    [Theory]
    [InlineData("GET lista")]
    [InlineData("GET detalhe")]
    [InlineData("POST item")]
    [InlineData("PUT item")]
    [InlineData("DELETE item")]
    [InlineData("GET movimentacoes")]
    [InlineData("POST movimentacao")]
    public async Task Cliente_ate_da_propria_obra_recebe_403_sem_corpo_e_nada_muda(string rota)
    {
        var c = await CriarCenarioAsync();

        // Token de Client (a politica AdminOrMaster decide pelo perfil; o vinculo a obra A nao abre a rota).
        using var response = await c.Client.SendAsync(Rota(rota, c, UserRole.Client));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var corpo = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Cimento", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("100", corpo);
        AssertNadaMudou(c);
    }

    [Theory]
    [InlineData("GET lista")]
    [InlineData("GET detalhe")]
    [InlineData("POST item")]
    [InlineData("PUT item")]
    [InlineData("DELETE item")]
    [InlineData("GET movimentacoes")]
    [InlineData("POST movimentacao")]
    public async Task Admin_e_master_passam_em_toda_obra_existente(string rota)
    {
        // ObraAccessService: Admin e Master tem acesso a toda obra (sem vinculo). Controle positivo do 403 acima.
        foreach (var role in new[] { UserRole.Admin, UserRole.Master })
        {
            var c = await CriarCenarioAsync();

            using var response = await c.Client.SendAsync(Rota(rota, c, role));

            Assert.True((int)response.StatusCode is >= 200 and < 300, $"{rota} como {role}: veio {(int)response.StatusCode}");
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
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(obra)}/{c.CimentoId}", role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(obra), role, c.AtorId, new { nome = "" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(obra)}/{c.CimentoId}", role, c.AtorId, new { nome = "" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(obra)}/{c.AreiaId}", role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Movs(obra, c.CimentoId), role, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(obra, c.CimentoId), role, c.AtorId, Mov("xx", -1m))));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Cliente_em_obra_inexistente_recebe_403_pela_politica_sem_revelar_a_obra()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(HttpMethod.Get, Base(Guid.NewGuid()), UserRole.Client, c.ClienteId)));
    }

    // ---------- IDOR: item de OUTRA obra ----------

    [Fact]
    public async Task Get_de_item_de_outra_obra_retorna_404()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.TijoloId}", UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraBId)}/{c.CimentoId}", UserRole.Master, c.AtorId)));
    }

    [Fact]
    public async Task Put_de_item_de_outra_obra_retorna_404_mesmo_com_corpo_invalido_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.TijoloId}", UserRole.Admin, c.AtorId, new { nome = "Invadido", unidade = "x" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.TijoloId}", UserRole.Admin, c.AtorId, new { nome = "" })));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Delete_de_item_de_outra_obra_retorna_404_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.TijoloId}", UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraBId)}/{c.AreiaId}", UserRole.Master, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Historico_de_item_de_outra_obra_retorna_404_sem_vazar_movimentacoes()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Movs(c.ObraAId, c.TijoloId), UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Movs(c.ObraBId, c.CimentoId), UserRole.Master, c.AtorId)));
    }

    [Fact]
    public async Task Registrar_movimentacao_em_item_de_outra_obra_retorna_404_mesmo_com_corpo_invalido_e_saldo_intacto()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.TijoloId), UserRole.Admin, c.AtorId, Mov("saida", 10m))));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.TijoloId), UserRole.Admin, c.AtorId, Mov("xx", -5m))));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraBId, c.CimentoId), UserRole.Master, c.AtorId, Mov("entrada", 10m))));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Lista_de_uma_obra_nunca_traz_item_de_outra()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(["Areia", "Cimento"], await NomesAsync(c, c.ObraAId));
        Assert.Equal(["Tijolo"], await NomesAsync(c, c.ObraBId));
        // A busca tambem respeita a obra.
        Assert.Empty(await NomesAsync(c, c.ObraAId, "?busca=Tijolo"));
    }

    // ---------- Rotas planas antigas removidas ----------

    [Fact]
    public async Task Rotas_planas_antigas_nao_existem_mais()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, "/estoque/itens", UserRole.Admin, c.AtorId, new { obraId = c.ObraAId, nome = "Legado", unidade = "un" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, $"/estoque/itens/{c.CimentoId}/movimentacoes", UserRole.Admin, c.AtorId, Mov("saida", 1m))));
        AssertNadaMudou(c);
    }

    // ---------- Criar item ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Post_item_retorna_201_com_location_aninhado_aparado_saldo_zero_e_audita_so_o_id(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), role, c.AtorId,
            new { nome = "  Brita 1  ", unidade = " m3 " }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var raiz = json.RootElement;
        var id = raiz.GetProperty("id").GetGuid();
        Assert.Equal($"{Base(c.ObraAId)}/{id}", response.Headers.Location!.OriginalString);
        Assert.Equal(c.ObraAId, raiz.GetProperty("obraId").GetGuid());
        Assert.Equal("Brita 1", raiz.GetProperty("nome").GetString());
        Assert.Equal("m3", raiz.GetProperty("unidade").GetString());
        Assert.Equal(0m, raiz.GetProperty("quantidadeAtual").GetDecimal());
        Assert.True(raiz.TryGetProperty("createdAt", out _));
        Assert.True(raiz.TryGetProperty("updatedAt", out _));

        Assert.Equal(4, c.Estoque.Itens.Count);
        Assert.Equal(2, c.Estoque.Movimentacoes.Count); // item novo nao gera movimentacao
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("estoque_item_criado", log.Acao);
        Assert.Equal("estoque_item", log.Entidade);
        Assert.Equal(id, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Post_item_ignora_obraId_e_quantidade_inicial_do_corpo()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId,
            new { obraId = c.ObraBId, nome = "Eva", unidade = "un", quantidadeInicial = 999m, quantidadeAtual = 999m }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var eva = c.Estoque.Itens.Single(i => i.Nome == "Eva");
        Assert.Equal(c.ObraAId, eva.ObraId);
        Assert.Equal(0m, eva.QuantidadeAtual);
    }

    [Fact]
    public async Task Post_item_aceita_limites_de_tamanho()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId,
            new { nome = new string('a', 150), unidade = new string('b', 20) })));
    }

    public static TheoryData<string, string> CorposItemInvalidos => new()
    {
        { "sem nome", """{ "unidade": "un" }""" },
        { "sem unidade", """{ "nome": "A" }""" },
        { "nome nulo", """{ "nome": null, "unidade": "un" }""" },
        { "nome vazio", """{ "nome": "  ", "unidade": "un" }""" },
        { "unidade vazia", """{ "nome": "A", "unidade": "  " }""" },
        { "nome com 151 caracteres", $$"""{ "nome": "{{new string('a', 151)}}", "unidade": "un" }""" },
        { "unidade com 21 caracteres", $$"""{ "nome": "A", "unidade": "{{new string('a', 21)}}" }""" },
        { "nome com controle", """{ "nome": "Cimento\u0000", "unidade": "un" }""" },
        { "unidade com controle", """{ "nome": "A", "unidade": "a\r\nb" }""" },
        { "nome numerico", """{ "nome": 123, "unidade": "un" }""" },
        { "unidade numerica", """{ "nome": "A", "unidade": 5 }""" },
        { "json quebrado", """{ "nome": "A" """ },
        { "corpo vazio", "" },
    };

    [Theory]
    [MemberData(nameof(CorposItemInvalidos))]
    public async Task Post_item_invalido_retorna_400_nunca_500_e_nao_grava(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Post, Base(c.ObraAId), c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Post_item_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, Guid.NewGuid(), new { nome = "Fantasma", unidade = "un" }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Listar, busca e ordenacao ----------

    [Fact]
    public async Task Get_lista_ordenada_por_nome_com_todos_os_campos_sem_paginacao()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "Zinco", unidade = "kg" }));
        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "Aco", unidade = "kg" }));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Base(c.ObraAId), UserRole.Master, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Array, json.RootElement.ValueKind);
        var nomes = json.RootElement.EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToList();
        Assert.Equal(["Aco", "Areia", "Cimento", "Zinco"], nomes);
        var cimento = json.RootElement.EnumerateArray().Single(e => e.GetProperty("nome").GetString() == "Cimento");
        Assert.Equal(c.CimentoId, cimento.GetProperty("id").GetGuid());
        Assert.Equal("saco", cimento.GetProperty("unidade").GetString());
        Assert.Equal(100m, cimento.GetProperty("quantidadeAtual").GetDecimal());
        Assert.Equal(c.ObraAId, cimento.GetProperty("obraId").GetGuid());
    }

    [Fact]
    public async Task Get_lista_sem_resultado_retorna_array_vazio()
    {
        var c = await CriarCenarioAsync();

        Assert.Empty(await NomesAsync(c, c.ObraBId, "?busca=nada-aqui"));
    }

    [Theory]
    [InlineData("?busca=cimento", "Cimento")]
    [InlineData("?busca=SACO", "Cimento")]
    [InlineData("?busca=m3", "Areia")]
    [InlineData("?busca=e", "Areia,Cimento")]
    [InlineData("?busca=nao-existe", "")]
    [InlineData("?busca=", "Areia,Cimento")]
    [InlineData("?busca=%20%20", "Areia,Cimento")]
    public async Task Get_aplica_busca_em_nome_e_unidade(string query, string esperados)
    {
        var c = await CriarCenarioAsync();

        var nomes = await NomesAsync(c, c.ObraAId, query);

        var esperado = esperados.Length == 0 ? new List<string>() : esperados.Split(',').ToList();
        Assert.Equal(esperado, nomes);
    }

    [Theory]
    [InlineData("%")]
    [InlineData("_")]
    [InlineData("C_mento")]
    [InlineData("Cim%")]
    public async Task Get_busca_trata_percentual_e_sublinhado_como_texto_literal(string busca)
    {
        var c = await CriarCenarioAsync();

        Assert.Empty(await NomesAsync(c, c.ObraAId, "?busca=" + Uri.EscapeDataString(busca)));
    }

    [Fact]
    public async Task Get_busca_acha_percentual_literal_no_nome()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "Cal 100% Pura_X", unidade = "kg" }));

        Assert.Equal(["Cal 100% Pura_X"], await NomesAsync(c, c.ObraAId, "?busca=" + Uri.EscapeDataString("100%")));
        Assert.Equal(["Cal 100% Pura_X"], await NomesAsync(c, c.ObraAId, "?busca=" + Uri.EscapeDataString("a_X")));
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
    public async Task Get_item_por_id_retorna_200_com_o_registro()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{c.CimentoId}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(c.CimentoId, json.RootElement.GetProperty("id").GetGuid());
        Assert.Equal(c.ObraAId, json.RootElement.GetProperty("obraId").GetGuid());
        Assert.Equal("Cimento", json.RootElement.GetProperty("nome").GetString());
        Assert.Equal("saco", json.RootElement.GetProperty("unidade").GetString());
        Assert.Equal(100m, json.RootElement.GetProperty("quantidadeAtual").GetDecimal());
    }

    [Fact]
    public async Task Get_item_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId)));
    }

    // ---------- Atualizar item ----------

    [Fact]
    public async Task Put_altera_nome_e_unidade_sem_tocar_no_saldo_e_audita()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CimentoId}", UserRole.Admin, c.AtorId,
            new { nome = "  Cimento CP-II  ", unidade = " kg ", quantidadeAtual = 5m }));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Cimento CP-II", json.RootElement.GetProperty("nome").GetString());
        Assert.Equal("kg", json.RootElement.GetProperty("unidade").GetString());
        Assert.Equal(100m, json.RootElement.GetProperty("quantidadeAtual").GetDecimal());
        Assert.Equal(c.ObraAId, json.RootElement.GetProperty("obraId").GetGuid());

        Assert.Equal(100m, Saldo(c, c.CimentoId));
        Assert.Equal(3, c.Estoque.Itens.Count);
        Assert.Equal(2, c.Estoque.Movimentacoes.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("estoque_item_atualizado", log.Acao);
        Assert.Equal("estoque_item", log.Entidade);
        Assert.Equal(c.CimentoId, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
        // Os outros itens nao foram tocados.
        Assert.Equal("Tijolo", c.Estoque.Itens.Single(i => i.Id == c.TijoloId).Nome);
        Assert.Equal("Areia", c.Estoque.Itens.Single(i => i.Id == c.AreiaId).Nome);
    }

    [Fact]
    public async Task Put_inexistente_retorna_404_mesmo_com_corpo_invalido()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { nome = "X", unidade = "un" })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { nome = "" })));

        AssertNadaMudou(c);
    }

    public static TheoryData<string, string> CorposItemPutInvalidos => new()
    {
        { "sem nome", """{ "unidade": "un" }""" },
        { "sem unidade", """{ "nome": "A" }""" },
        { "nome vazio", """{ "nome": "", "unidade": "un" }""" },
        { "nome com 151 caracteres", $$"""{ "nome": "{{new string('a', 151)}}", "unidade": "un" }""" },
        { "unidade com 21 caracteres", $$"""{ "nome": "A", "unidade": "{{new string('a', 21)}}" }""" },
        { "nome com controle", """{ "nome": "a\tb", "unidade": "un" }""" },
        { "unidade com controle", """{ "nome": "A", "unidade": "u\u0007" }""" },
        { "json quebrado", """{ "nome": """ },
    };

    [Theory]
    [MemberData(nameof(CorposItemPutInvalidos))]
    public async Task Put_invalido_retorna_400_nunca_500_e_nao_altera(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CimentoId}", c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CimentoId}", UserRole.Master, Guid.NewGuid(), new { nome = "Fantasma", unidade = "un" }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Remover item ----------

    [Fact]
    public async Task Delete_de_item_sem_movimentacoes_retorna_204_audita_e_repetir_retorna_404()
    {
        var c = await CriarCenarioAsync();
        var rota = $"{Base(c.ObraAId)}/{c.AreiaId}";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));

        Assert.DoesNotContain(c.Estoque.Itens, i => i.Id == c.AreiaId);
        Assert.Equal(2, c.Estoque.Itens.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("estoque_item_removido", log.Acao);
        Assert.Equal("estoque_item", log.Entidade);
        Assert.Equal(c.AreiaId, log.EntidadeId);
        Assert.Null(log.Detalhes);

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));
        Assert.Single(c.Logs.Logs);
    }

    [Fact]
    public async Task Delete_de_item_com_movimentacoes_retorna_409_e_preserva_item_e_historico()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.CimentoId}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("movimenta", await response.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Delete_de_item_que_ganhou_movimentacao_depois_de_criado_retorna_409()
    {
        var c = await CriarCenarioAsync();
        // Areia estava removivel; uma entrada passa a proteger o historico.
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.AreiaId), UserRole.Admin, c.AtorId, Mov("entrada", 3m))));

        Assert.Equal(HttpStatusCode.Conflict, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.AreiaId}", UserRole.Admin, c.AtorId)));
        Assert.Contains(c.Estoque.Itens, i => i.Id == c.AreiaId);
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

        var status = await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.AreiaId}", UserRole.Admin, Guid.NewGuid()));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Movimentacoes ----------

    [Fact]
    public async Task Entrada_soma_ao_saldo_devolve_movimentacao_e_saldo_novo_e_audita_tipo_e_quantidade()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, c.AtorId,
            Mov("entrada", 25.5m, "2025-06-15")));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(Movs(c.ObraAId, c.CimentoId), response.Headers.Location!.OriginalString);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(125.5m, json.RootElement.GetProperty("quantidadeAtual").GetDecimal());
        var mov = json.RootElement.GetProperty("movimentacao");
        Assert.Equal(c.CimentoId, mov.GetProperty("itemId").GetGuid());
        Assert.Equal("Entrada", mov.GetProperty("tipo").GetString());
        Assert.Equal(25.5m, mov.GetProperty("quantidade").GetDecimal());
        Assert.Equal("2025-06-15", mov.GetProperty("data").GetString());
        Assert.True(mov.TryGetProperty("createdAt", out _));

        Assert.Equal(125.5m, Saldo(c, c.CimentoId));
        Assert.Equal(3, c.Estoque.Movimentacoes.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("estoque_movimentacao_registrada", log.Acao);
        Assert.Equal("estoque_movimentacao", log.Entidade);
        Assert.Equal(mov.GetProperty("id").GetGuid(), log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        using var detalhes = JsonDocument.Parse(log.Detalhes!);
        Assert.Equal("entrada", detalhes.RootElement.GetProperty("tipo").GetString());
        Assert.Equal(25.5m, detalhes.RootElement.GetProperty("quantidade").GetDecimal());
        Assert.DoesNotContain("Cimento", log.Detalhes!, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Saida_subtrai_do_saldo_e_pode_zerar_o_item()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Master, c.AtorId, Mov("saida", 40m)));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(60m, json.RootElement.GetProperty("quantidadeAtual").GetDecimal());
        Assert.Equal("Saida", json.RootElement.GetProperty("movimentacao").GetProperty("tipo").GetString());
        Assert.Equal(60m, Saldo(c, c.CimentoId));

        // Saida exatamente igual ao saldo e permitida (saldo 0, nao negativo).
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, c.AtorId, Mov("saida", 60m))));
        Assert.Equal(0m, Saldo(c, c.CimentoId));
    }

    [Fact]
    public async Task Saida_acima_do_saldo_retorna_409_com_mensagem_e_nada_e_gravado()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, c.AtorId, Mov("saida", 100.01m)));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("Saldo insuficiente", await response.Content.ReadAsStringAsync());
        AssertNadaMudou(c);
        // Item novo (saldo 0): qualquer saida e recusada.
        Assert.Equal(HttpStatusCode.Conflict, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.AreiaId), UserRole.Admin, c.AtorId, Mov("saida", 0.01m))));
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Entrada_que_estoura_o_limite_do_saldo_retorna_409_e_nada_e_gravado()
    {
        var c = await CriarCenarioAsync();

        // 100 + 9.999.999.999,99 passa de NUMERIC(12,2).
        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, c.AtorId, Mov("entrada", 9_999_999_999.99m)));

        Assert.Equal(HttpStatusCode.Conflict, status);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Tipo_aceita_qualquer_caixa_e_espacos_nas_pontas()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, c.AtorId, Mov("ENTRADA", 1m))));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, c.AtorId, Mov(" Saida ", 1m))));
        Assert.Equal(100m, Saldo(c, c.CimentoId));
    }

    [Fact]
    public async Task Data_de_hoje_e_aceita_e_a_quantidade_minima_e_o_maximo_tambem()
    {
        var c = await CriarCenarioAsync();
        var hoje = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.AreiaId), UserRole.Admin, c.AtorId, Mov("entrada", 0.01m, hoje))));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraBId, c.TijoloId), UserRole.Admin, c.AtorId, Mov("entrada", 9_999_999_949.99m, "2000-01-01"))));
    }

    public static TheoryData<string, string> CorposMovimentacaoInvalidos => new()
    {
        { "sem tipo", """{ "quantidade": 1, "data": "2025-06-15" }""" },
        { "tipo vazio", """{ "tipo": " ", "quantidade": 1, "data": "2025-06-15" }""" },
        { "tipo invalido", """{ "tipo": "ajuste", "quantidade": 1, "data": "2025-06-15" }""" },
        { "tipo numerico", """{ "tipo": 1, "quantidade": 1, "data": "2025-06-15" }""" },
        { "sem quantidade", """{ "tipo": "entrada", "data": "2025-06-15" }""" },
        { "quantidade nula", """{ "tipo": "entrada", "quantidade": null, "data": "2025-06-15" }""" },
        { "quantidade zero", """{ "tipo": "entrada", "quantidade": 0, "data": "2025-06-15" }""" },
        { "quantidade negativa", """{ "tipo": "saida", "quantidade": -1, "data": "2025-06-15" }""" },
        { "quantidade com 3 casas", """{ "tipo": "entrada", "quantidade": 1.005, "data": "2025-06-15" }""" },
        { "quantidade acima do limite", """{ "tipo": "entrada", "quantidade": 10000000000.00, "data": "2025-06-15" }""" },
        { "quantidade texto", """{ "tipo": "entrada", "quantidade": "abc", "data": "2025-06-15" }""" },
        { "quantidade absurda", """{ "tipo": "entrada", "quantidade": 1e300, "data": "2025-06-15" }""" },
        { "sem data", """{ "tipo": "entrada", "quantidade": 1 }""" },
        { "data nula", """{ "tipo": "entrada", "quantidade": 1, "data": null }""" },
        { "data futura", $$"""{ "tipo": "entrada", "quantidade": 1, "data": "{{DateTime.UtcNow.AddDays(2):yyyy-MM-dd}}" }""" },
        { "data antes de 2000", """{ "tipo": "entrada", "quantidade": 1, "data": "1999-12-31" }""" },
        { "data impossivel", """{ "tipo": "entrada", "quantidade": 1, "data": "2025-13-45" }""" },
        { "data em outro formato", """{ "tipo": "entrada", "quantidade": 1, "data": "15/06/2025" }""" },
        { "data numerica", """{ "tipo": "entrada", "quantidade": 1, "data": 20250615 }""" },
        { "json quebrado", """{ "tipo": "entrada" """ },
        { "corpo vazio", "" },
    };

    [Theory]
    [MemberData(nameof(CorposMovimentacaoInvalidos))]
    public async Task Movimentacao_invalida_retorna_400_nunca_500_e_nao_grava(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Movimentacao_inexistente_item_retorna_404_mesmo_com_corpo_invalido()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, Guid.NewGuid()), UserRole.Admin, c.AtorId, Mov("entrada", 1m))));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, Guid.NewGuid()), UserRole.Admin, c.AtorId, Mov("xx", -1m))));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, Movs(c.ObraAId, Guid.NewGuid()), UserRole.Admin, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Movimentacao_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, Guid.NewGuid(), Mov("entrada", 1m)));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Movimentacoes_sao_imutaveis_nao_ha_put_nem_delete()
    {
        var c = await CriarCenarioAsync();
        var mov = c.Estoque.Movimentacoes.First(m => m.ItemId == c.CimentoId);
        var rota = $"{Movs(c.ObraAId, c.CimentoId)}/{mov.Id}";

        var put = await EnviarAsync(c, Pedido(HttpMethod.Put, rota, UserRole.Admin, c.AtorId, Mov("entrada", 1m)));
        var delete = await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId));

        Assert.True(put is HttpStatusCode.NotFound or HttpStatusCode.MethodNotAllowed, $"PUT: veio {(int)put}");
        Assert.True(delete is HttpStatusCode.NotFound or HttpStatusCode.MethodNotAllowed, $"DELETE: veio {(int)delete}");
        AssertNadaMudou(c);
    }

    // ---------- Historico ----------

    [Fact]
    public async Task Historico_vem_ordenado_por_data_desc_e_so_do_item()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, c.AtorId, Mov("saida", 2m, "2025-02-01")));
        await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, c.AtorId, Mov("entrada", 5m, "2025-03-01")));
        await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.AreiaId), UserRole.Admin, c.AtorId, Mov("entrada", 9m, "2025-04-01")));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Movs(c.ObraAId, c.CimentoId), UserRole.Master, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Array, json.RootElement.ValueKind);
        var itens = json.RootElement.EnumerateArray().ToList();
        Assert.Equal(["2025-03-01", "2025-02-01", "2025-01-10"], itens.Select(e => e.GetProperty("data").GetString()).ToList());
        Assert.Equal(["Entrada", "Saida", "Entrada"], itens.Select(e => e.GetProperty("tipo").GetString()).ToList());
        Assert.All(itens, e => Assert.Equal(c.CimentoId, e.GetProperty("itemId").GetGuid()));
        Assert.Equal(103m, Saldo(c, c.CimentoId));
    }

    [Fact]
    public async Task Historico_de_item_sem_movimentacoes_retorna_array_vazio()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, Movs(c.ObraAId, c.AreiaId), UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Array, json.RootElement.ValueKind);
        Assert.Equal(0, json.RootElement.GetArrayLength());
    }

    // ---------- Auditoria sem dado pessoal ----------

    [Fact]
    public async Task Auditoria_nunca_leva_nome_nem_unidade_do_item()
    {
        var c = await CriarCenarioAsync();

        await EnviarAsync(c, Pedido(HttpMethod.Post, Base(c.ObraAId), UserRole.Admin, c.AtorId, new { nome = "Segredo Silva", unidade = "sigilo" }));
        await EnviarAsync(c, Pedido(HttpMethod.Put, $"{Base(c.ObraAId)}/{c.CimentoId}", UserRole.Admin, c.AtorId, new { nome = "Outro Nome", unidade = "outra" }));
        await EnviarAsync(c, Pedido(HttpMethod.Post, Movs(c.ObraAId, c.CimentoId), UserRole.Admin, c.AtorId, Mov("entrada", 7m)));
        await EnviarAsync(c, Pedido(HttpMethod.Delete, $"{Base(c.ObraAId)}/{c.AreiaId}", UserRole.Admin, c.AtorId));

        Assert.Equal(
            ["estoque_item_criado", "estoque_item_atualizado", "estoque_movimentacao_registrada", "estoque_item_removido"],
            c.Logs.Logs.Select(l => l.Acao).ToList());
        Assert.All(c.Logs.Logs, l =>
        {
            var tudo = $"{l.Acao}|{l.Entidade}|{l.Detalhes}";
            foreach (var pessoal in new[] { "Segredo", "sigilo", "Outro", "outra", "Cimento", "saco", "Areia", "m3" })
            {
                Assert.DoesNotContain(pessoal, tudo, StringComparison.OrdinalIgnoreCase);
            }
        });
    }
}
