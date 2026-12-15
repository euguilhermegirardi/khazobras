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
/// Modulo Fornecedores (SPEC secao 6 item 15), cadastro global sem escopo de obra: pipeline HTTP real com
/// repositorios em memoria. Politica AdminOrMaster em TODAS as rotas (401 sem token, 403 Client, nada muda),
/// feliz de cada rota, 404 antes do corpo, 400 por validacao (e JSON/tipo malformado, nunca 500), 409 de CNPJ/CPF
/// repetido (o proprio registro nao conflita), filtros e ordenacao, auditoria sem dado pessoal e ator
/// inexistente = 401 sem gravar.
/// </summary>
public sealed class FornecedorAdminTests : IClassFixture<ApiFactory>
{
    private const string DocumentoCimento = "12.345.678/0001-95";

    private readonly ApiFactory _factory;

    public FornecedorAdminTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(
        HttpClient Client,
        FakeFornecedorRepository Fornecedores,
        FakeLogAuditoriaRepository Logs,
        Guid AtorId,
        Guid CimentoId,
        Guid AreiaId);

    /// <summary>
    /// Dois fornecedores: "Cimento Forte" (ativo, categoria Cimento, documento, contato) e "Areia Azul"
    /// (inativo, categoria Agregados, sem documento).
    /// </summary>
    private async Task<Cenario> CriarCenarioAsync()
    {
        var fornecedores = new FakeFornecedorRepository();
        var logs = new FakeLogAuditoriaRepository();

        var cimentoId = Guid.NewGuid();
        fornecedores.Semear(new Fornecedor
        {
            Id = cimentoId,
            Nome = "Cimento Forte",
            CnpjCpf = DocumentoCimento,
            Contato = "vendas@cimento.example.com",
            Categoria = "Cimento",
            Ativo = true,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

        var areiaId = Guid.NewGuid();
        fornecedores.Semear(new Fornecedor
        {
            Id = areiaId,
            Nome = "Areia Azul",
            Categoria = "Agregados",
            Ativo = false,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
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
                services.AddSingleton<IFornecedorRepository>(fornecedores);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<IUserRepository>(usuarios);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, fornecedores, logs, atorId, cimentoId, areiaId);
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
        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/fornecedores" + query, UserRole.Admin, c.AtorId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToList();
    }

    private static void AssertNadaMudou(Cenario c)
    {
        Assert.Equal(0, c.Fornecedores.Gravacoes);
        Assert.Equal(2, c.Fornecedores.Fornecedores.Count);
        var cimento = c.Fornecedores.Fornecedores.Single(f => f.Id == c.CimentoId);
        Assert.Equal("Cimento Forte", cimento.Nome);
        Assert.Equal(DocumentoCimento, cimento.CnpjCpf);
        Assert.Equal("Cimento", cimento.Categoria);
        Assert.True(cimento.Ativo);
        var areia = c.Fornecedores.Fornecedores.Single(f => f.Id == c.AreiaId);
        Assert.Equal("Areia Azul", areia.Nome);
        Assert.False(areia.Ativo);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- 401 / 403 em TODAS as rotas (inclusive as que ja existiam) ----------

    private static HttpRequestMessage Rota(string nome, Cenario c, UserRole? role) => nome switch
    {
        "GET lista" => Pedido(HttpMethod.Get, "/fornecedores", role, c.AtorId),
        "GET detalhe" => Pedido(HttpMethod.Get, $"/fornecedores/{c.CimentoId}", role, c.AtorId),
        "POST" => Pedido(HttpMethod.Post, "/fornecedores", role, c.AtorId, new { nome = "Novo" }),
        "PUT" => Pedido(HttpMethod.Put, $"/fornecedores/{c.CimentoId}", role, c.AtorId, new { nome = "Alterado", ativo = false }),
        "DELETE" => Pedido(HttpMethod.Delete, $"/fornecedores/{c.CimentoId}", role, c.AtorId),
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
        Assert.DoesNotContain("Cimento", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("12.345", corpo);
        AssertNadaMudou(c);
    }

    // ---------- Criar ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Post_retorna_201_com_location_aparado_ativo_por_padrao_e_audita_so_o_id(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, "/fornecedores", role, c.AtorId,
            new { nome = "  Tijolos Silva  ", cnpjCpf = " 987.654.321-00 ", contato = " 11 90000-0000 ", categoria = " Alvenaria " }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var raiz = json.RootElement;
        var id = raiz.GetProperty("id").GetGuid();
        Assert.Equal($"/fornecedores/{id}", response.Headers.Location!.OriginalString);
        Assert.Equal("Tijolos Silva", raiz.GetProperty("nome").GetString());
        Assert.Equal("987.654.321-00", raiz.GetProperty("cnpjCpf").GetString());
        Assert.Equal("11 90000-0000", raiz.GetProperty("contato").GetString());
        Assert.Equal("Alvenaria", raiz.GetProperty("categoria").GetString());
        Assert.True(raiz.GetProperty("ativo").GetBoolean());

        Assert.Equal(3, c.Fornecedores.Fornecedores.Count);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("fornecedor_criado", log.Acao);
        Assert.Equal("fornecedor", log.Entidade);
        Assert.Equal(id, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Post_aceita_so_o_nome_ativo_false_e_campos_vazios_viram_nulos()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "So nome" })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "Parado", ativo = false })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "Vazios", cnpjCpf = "  ", contato = "", categoria = "   " })));

        var soNome = c.Fornecedores.Fornecedores.Single(f => f.Nome == "So nome");
        Assert.True(soNome.Ativo);
        Assert.Null(soNome.CnpjCpf);
        Assert.False(c.Fornecedores.Fornecedores.Single(f => f.Nome == "Parado").Ativo);
        var vazios = c.Fornecedores.Fornecedores.Single(f => f.Nome == "Vazios");
        Assert.Null(vazios.CnpjCpf);
        Assert.Null(vazios.Contato);
        Assert.Null(vazios.Categoria);
    }

    [Theory]
    [InlineData("98.765.432/0001-10")]
    [InlineData("98765432000110")]
    [InlineData("123.456.789-09")]
    [InlineData("12345678909")]
    public async Task Post_aceita_cnpj_e_cpf_com_ou_sem_pontuacao(string documento)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "Doc", cnpjCpf = documento }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(documento, json.RootElement.GetProperty("cnpjCpf").GetString()); // guardado como digitado
    }

    [Fact]
    public async Task Post_aceita_limites_maximos()
    {
        var c = await CriarCenarioAsync();
        var corpo = new
        {
            nome = new string('a', 150),
            cnpjCpf = "98.765.432/0001-10",
            contato = new string('b', 150),
            categoria = new string('c', 100)
        };

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Master, c.AtorId, corpo)));
    }

    public static TheoryData<string, string> CorposInvalidos => new()
    {
        { "sem nome", """{ "categoria": "Cimento" }""" },
        { "nome nulo", """{ "nome": null }""" },
        { "nome vazio", """{ "nome": "  " }""" },
        { "nome com 151 caracteres", $$"""{ "nome": "{{new string('a', 151)}}" }""" },
        { "nome com controle", """{ "nome": "Cimento\u0000" }""" },
        { "documento curto", """{ "nome": "A", "cnpjCpf": "12345" }""" },
        { "documento com letras", """{ "nome": "A", "cnpjCpf": "1234567890A" }""" },
        { "documento com 21 caracteres", """{ "nome": "A", "cnpjCpf": "12345678000195123456 " }""" },
        { "documento com quebra de linha", """{ "nome": "A", "cnpjCpf": "12345678\n000195" }""" },
        { "documento com quebra de linha no fim", """{ "nome": "A", "cnpjCpf": "12345678000195\n" }""" },
        { "documento com tabulacao", """{ "nome": "A", "cnpjCpf": "12345678\t000195" }""" },
        { "contato com 151 caracteres", $$"""{ "nome": "A", "contato": "{{new string('a', 151)}}" }""" },
        { "contato com controle", """{ "nome": "A", "contato": "a\r\nb" }""" },
        { "categoria com 101 caracteres", $$"""{ "nome": "A", "categoria": "{{new string('a', 101)}}" }""" },
        { "categoria com controle", """{ "nome": "A", "categoria": "Cim\tento" }""" },
        { "ativo texto", """{ "nome": "A", "ativo": "abc" }""" },
        { "ativo texto true", """{ "nome": "A", "ativo": "true" }""" },
        { "ativo numerico", """{ "nome": "A", "ativo": 1 }""" },
        { "nome numerico", """{ "nome": 123 }""" },
        { "json quebrado", """{ "nome": "A" """ },
        { "corpo vazio", "" },
    };

    [Theory]
    [MemberData(nameof(CorposInvalidos))]
    public async Task Post_invalido_retorna_400_nunca_500_e_nao_grava(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Post, "/fornecedores", c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Theory]
    [InlineData("12345678000195")]
    [InlineData("12.345.678/0001-95")]
    [InlineData(" 12 345 678 0001 95 ")]
    public async Task Post_com_documento_ja_cadastrado_retorna_409_comparando_so_digitos(string documento)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "Outro", cnpjCpf = documento }));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        // Nao revela qual fornecedor tem o documento.
        Assert.DoesNotContain("Cimento", await response.Content.ReadAsStringAsync());
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Post_sem_documento_nunca_conflita_com_outro_sem_documento()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "Sem doc 1" })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "Sem doc 2" })));
    }

    [Fact]
    public async Task Post_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, Guid.NewGuid(), new { nome = "Fantasma" }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Listar, filtros e ordenacao ----------

    [Fact]
    public async Task Get_lista_ordenada_por_nome_com_categoria_e_ativo()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "Zinco SA" }));
        await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "Aco Brasil" }));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/fornecedores", UserRole.Master, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Array, json.RootElement.ValueKind); // lista simples, sem paginacao
        var nomes = json.RootElement.EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToList();
        Assert.Equal(["Aco Brasil", "Areia Azul", "Cimento Forte", "Zinco SA"], nomes);
        var cimento = json.RootElement.EnumerateArray().Single(e => e.GetProperty("nome").GetString() == "Cimento Forte");
        Assert.Equal("Cimento", cimento.GetProperty("categoria").GetString());
        Assert.True(cimento.GetProperty("ativo").GetBoolean());
        Assert.Equal(DocumentoCimento, cimento.GetProperty("cnpjCpf").GetString());
        var areia = json.RootElement.EnumerateArray().Single(e => e.GetProperty("nome").GetString() == "Areia Azul");
        Assert.False(areia.GetProperty("ativo").GetBoolean());
        Assert.Equal(JsonValueKind.Null, areia.GetProperty("cnpjCpf").ValueKind);
    }

    [Theory]
    [InlineData("?busca=cimento", "Cimento Forte")]
    [InlineData("?busca=AREIA", "Areia Azul")]
    [InlineData("?busca=vendas@cimento", "Cimento Forte")]
    [InlineData("?busca=0001-95", "Cimento Forte")]
    [InlineData("?busca=12345678000195", "Cimento Forte")]
    [InlineData("?busca=nao-existe", "")]
    [InlineData("?ativo=true", "Cimento Forte")]
    [InlineData("?ativo=false", "Areia Azul")]
    [InlineData("?categoria=agregados", "Areia Azul")]
    [InlineData("?categoria=Cimento&ativo=false", "")]
    [InlineData("?busca=azul&ativo=false&categoria=Agregados", "Areia Azul")]
    [InlineData("?busca=&categoria=", "Areia Azul,Cimento Forte")]
    [InlineData("?busca=%20%20", "Areia Azul,Cimento Forte")]
    public async Task Get_aplica_filtros_de_busca_ativo_e_categoria(string query, string esperados)
    {
        var c = await CriarCenarioAsync();

        var nomes = await NomesAsync(c, query);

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

        var nomes = await NomesAsync(c, "?busca=" + Uri.EscapeDataString(busca));

        Assert.Empty(nomes);
    }

    [Fact]
    public async Task Get_busca_acha_percentual_literal_no_nome()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId, new { nome = "100% Madeira_Dura" }));

        Assert.Equal(["100% Madeira_Dura"], await NomesAsync(c, "?busca=" + Uri.EscapeDataString("100%")));
        Assert.Equal(["100% Madeira_Dura"], await NomesAsync(c, "?busca=" + Uri.EscapeDataString("a_D")));
    }

    [Theory]
    [InlineData("?ativo=abc")]
    [InlineData("?ativo=2")]
    public async Task Get_com_ativo_invalido_retorna_400_nunca_500(string query)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, "/fornecedores" + query, UserRole.Admin, c.AtorId)));
    }

    [Fact]
    public async Task Get_com_busca_ou_categoria_longas_demais_retorna_400()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, "/fornecedores?busca=" + new string('a', 151), UserRole.Admin, c.AtorId)));
        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(HttpMethod.Get, "/fornecedores?categoria=" + new string('a', 101), UserRole.Admin, c.AtorId)));
    }

    // ---------- Detalhe ----------

    [Fact]
    public async Task Get_por_id_retorna_200_com_os_campos_novos()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, $"/fornecedores/{c.CimentoId}", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Cimento Forte", json.RootElement.GetProperty("nome").GetString());
        Assert.Equal("Cimento", json.RootElement.GetProperty("categoria").GetString());
        Assert.True(json.RootElement.GetProperty("ativo").GetBoolean());
        Assert.Equal(c.CimentoId, json.RootElement.GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task Get_por_id_inexistente_retorna_404()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Get, $"/fornecedores/{Guid.NewGuid()}", UserRole.Admin, c.AtorId)));
    }

    // ---------- Atualizar ----------

    [Fact]
    public async Task Put_substitui_os_campos_audita_e_devolve_200()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"/fornecedores/{c.CimentoId}", UserRole.Admin, c.AtorId,
            new { nome = "  Cimento Forte Ltda  ", cnpjCpf = "98.765.432/0001-10", categoria = "Cimento e cal", ativo = true }));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Cimento Forte Ltda", json.RootElement.GetProperty("nome").GetString());
        Assert.Equal("Cimento e cal", json.RootElement.GetProperty("categoria").GetString());

        var cimento = c.Fornecedores.Fornecedores.Single(f => f.Id == c.CimentoId);
        Assert.Null(cimento.Contato); // substituicao completa: omitido = sem valor
        Assert.Equal("98.765.432/0001-10", cimento.CnpjCpf);
        var log = Assert.Single(c.Logs.Logs); // ativo nao mudou: so fornecedor_atualizado
        Assert.Equal("fornecedor_atualizado", log.Acao);
        Assert.Equal("fornecedor", log.Entidade);
        Assert.Equal(c.CimentoId, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
        Assert.Equal(2, c.Fornecedores.Fornecedores.Count);
    }

    [Fact]
    public async Task Put_desativa_e_reativa_auditando_a_mudanca_de_ativo()
    {
        var c = await CriarCenarioAsync();
        var rota = $"/fornecedores/{c.CimentoId}";

        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(HttpMethod.Put, rota, UserRole.Admin, c.AtorId, new { nome = "Cimento Forte", ativo = false })));
        Assert.False(c.Fornecedores.Fornecedores.Single(f => f.Id == c.CimentoId).Ativo);
        Assert.Equal(["fornecedor_atualizado", "fornecedor_desativado"], c.Logs.Logs.Select(l => l.Acao).ToList());

        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(HttpMethod.Put, rota, UserRole.Admin, c.AtorId, new { nome = "Cimento Forte", ativo = true })));
        Assert.True(c.Fornecedores.Fornecedores.Single(f => f.Id == c.CimentoId).Ativo);
        Assert.Equal("fornecedor_ativado", c.Logs.Logs[^1].Acao);
        Assert.All(c.Logs.Logs, l => Assert.Null(l.Detalhes));
    }

    [Theory]
    [InlineData("12.345.678/0001-95")]
    [InlineData("12345678000195")]
    public async Task Put_mantendo_o_proprio_documento_nao_e_conflito(string documento)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"/fornecedores/{c.CimentoId}", UserRole.Admin, c.AtorId,
            new { nome = "Cimento Forte", cnpjCpf = documento, ativo = true }));

        Assert.Equal(HttpStatusCode.OK, status);
    }

    [Fact]
    public async Task Put_com_documento_de_outro_fornecedor_retorna_409_e_nao_altera()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"/fornecedores/{c.AreiaId}", UserRole.Admin, c.AtorId,
            new { nome = "Areia Azul", cnpjCpf = "12345678000195", ativo = false }));

        Assert.Equal(HttpStatusCode.Conflict, status);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_inexistente_retorna_404_mesmo_com_corpo_invalido()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"/fornecedores/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { nome = "X", ativo = true })));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"/fornecedores/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { nome = "" })));
        // JSON quebrado ou tipo errado ("ativo": "abc") e recusado (400) ja no binding, antes do handler checar o 404.

        AssertNadaMudou(c);
    }

    public static TheoryData<string, string> CorposPutInvalidos => new()
    {
        { "sem ativo", """{ "nome": "Cimento Forte" }""" },
        { "ativo nulo", """{ "nome": "Cimento Forte", "ativo": null }""" },
        { "ativo texto", """{ "nome": "Cimento Forte", "ativo": "abc" }""" },
        { "ativo numerico", """{ "nome": "Cimento Forte", "ativo": 0 }""" },
        { "sem nome", """{ "ativo": true }""" },
        { "nome vazio", """{ "nome": "", "ativo": true }""" },
        { "nome com 151 caracteres", $$"""{ "nome": "{{new string('a', 151)}}", "ativo": true }""" },
        { "documento invalido", """{ "nome": "A", "cnpjCpf": "123", "ativo": true }""" },
        { "documento com letras", """{ "nome": "A", "cnpjCpf": "1234567890A", "ativo": true }""" },
        { "contato com 151 caracteres", $$"""{ "nome": "A", "contato": "{{new string('a', 151)}}", "ativo": true }""" },
        { "categoria com 101 caracteres", $$"""{ "nome": "A", "categoria": "{{new string('a', 101)}}", "ativo": true }""" },
        { "categoria com controle", """{ "nome": "A", "categoria": "a\nb", "ativo": true }""" },
        { "json quebrado", """{ "nome": """ },
    };

    [Theory]
    [MemberData(nameof(CorposPutInvalidos))]
    public async Task Put_invalido_retorna_400_nunca_500_e_nao_altera(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(HttpMethod.Put, $"/fornecedores/{c.CimentoId}", c, json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_com_token_de_usuario_inexistente_retorna_401_e_nao_grava()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, $"/fornecedores/{c.CimentoId}", UserRole.Master, Guid.NewGuid(), new { nome = "Fantasma", ativo = false }));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Remover ----------

    [Fact]
    public async Task Delete_retorna_204_audita_e_repetir_retorna_404()
    {
        var c = await CriarCenarioAsync();
        var rota = $"/fornecedores/{c.CimentoId}";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));

        Assert.DoesNotContain(c.Fornecedores.Fornecedores, f => f.Id == c.CimentoId);
        Assert.Single(c.Fornecedores.Fornecedores);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("fornecedor_removido", log.Acao);
        Assert.Equal(c.CimentoId, log.EntidadeId);
        Assert.Null(log.Detalhes);

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));
        Assert.Single(c.Logs.Logs);
    }

    [Fact]
    public async Task Delete_inexistente_retorna_404_e_nao_audita()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, $"/fornecedores/{Guid.NewGuid()}", UserRole.Master, c.AtorId)));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Delete_com_token_de_usuario_inexistente_retorna_401_e_nao_remove()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Delete, $"/fornecedores/{c.CimentoId}", UserRole.Admin, Guid.NewGuid()));

        Assert.Equal(HttpStatusCode.Unauthorized, status);
        AssertNadaMudou(c);
    }

    // ---------- Auditoria sem dado pessoal ----------

    [Fact]
    public async Task Auditoria_nunca_leva_nome_documento_nem_contato()
    {
        var c = await CriarCenarioAsync();

        await EnviarAsync(c, Pedido(HttpMethod.Post, "/fornecedores", UserRole.Admin, c.AtorId,
            new { nome = "Segredo Ltda", cnpjCpf = "987.654.321-00", contato = "segredo@example.com", categoria = "Sigilo" }));
        await EnviarAsync(c, Pedido(HttpMethod.Put, $"/fornecedores/{c.CimentoId}", UserRole.Admin, c.AtorId,
            new { nome = "Outro Nome", cnpjCpf = "111.222.333-44", contato = "outro@example.com", ativo = false }));
        await EnviarAsync(c, Pedido(HttpMethod.Delete, $"/fornecedores/{c.AreiaId}", UserRole.Admin, c.AtorId));

        // criado, atualizado, desativado (ativo mudou) e removido.
        Assert.Equal(
            ["fornecedor_criado", "fornecedor_atualizado", "fornecedor_desativado", "fornecedor_removido"],
            c.Logs.Logs.Select(l => l.Acao).ToList());
        Assert.All(c.Logs.Logs, l =>
        {
            Assert.Null(l.Detalhes);
            var tudo = $"{l.Acao}|{l.Entidade}|{l.Detalhes}";
            foreach (var pessoal in new[] { "Segredo", "987.654", "segredo@", "Sigilo", "Outro", "111.222", "outro@", "Cimento", "12.345", "Areia" })
            {
                Assert.DoesNotContain(pessoal, tudo, StringComparison.OrdinalIgnoreCase);
            }
        });
    }
}
