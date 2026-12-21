using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Obras;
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
/// Modulo Obras (SPEC secao 6 item 1): POST /obras, PUT /obras/{id}, GET /obras/{id} e GET /obras no pipeline HTTP real,
/// com repositorios em memoria. PUT: obra 404 -> acesso 403 -> corpo 400 -> gravacao -> auditoria. Politica AdminOrMaster
/// (401 sem token, 403 Client, inclusive em obra alheia e inexistente, sem vazar nada no corpo).
/// </summary>
public sealed class ObrasAdminTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public ObrasAdminTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(
        HttpClient Client,
        FakeObraRepository Obras,
        FakeLogAuditoriaRepository Logs,
        Guid AtorId,
        Guid ClienteId,
        Guid ObraAId,
        Guid ObraBId);

    /// <summary>Obra A "Casa Silva" (250000, em andamento) e obra B "Predio Centro" (900000). Client vinculado so a A.</summary>
    private async Task<Cenario> CriarCenarioAsync(bool atorExiste = true)
    {
        var vinculos = new FakeUserObraRepository();
        var obras = new FakeObraRepository(vinculos);
        var logs = new FakeLogAuditoriaRepository();
        var usuarios = new FakeUserRepository();

        var obraAId = Guid.NewGuid();
        var obraBId = Guid.NewGuid();
        await obras.CreateAsync(NovaObra(obraAId, "Casa Silva", 250000m, DateTime.UtcNow.AddDays(-2)));
        await obras.CreateAsync(NovaObra(obraBId, "Predio Centro", 900000m, DateTime.UtcNow.AddDays(-1)));

        var atorId = Guid.NewGuid();
        if (atorExiste)
        {
            await usuarios.CreateAsync(NovoUsuario(atorId, "ator@example.com", UserRole.Admin));
        }

        var clienteId = Guid.NewGuid();
        await usuarios.CreateAsync(NovoUsuario(clienteId, "cliente@example.com", UserRole.Client));
        await vinculos.LinkAsync(clienteId, obraAId);

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IObraRepository>(obras);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<IUserObraRepository>(vinculos);
                services.AddSingleton<IUserRepository>(usuarios);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        obras.ZerarGravacoes();
        return new Cenario(client, obras, logs, atorId, clienteId, obraAId, obraBId);
    }

    private static Obra NovaObra(Guid id, string nome, decimal valor, DateTime criadaEm, string? clienteNome = null) => new()
    {
        Id = id,
        Nome = nome,
        Endereco = "Rua Original, 1",
        ClienteNome = clienteNome,
        ValorContratado = valor,
        DataInicio = new DateOnly(2026, 1, 10),
        DataPrevisaoTermino = new DateOnly(2026, 12, 20),
        Status = ObraStatus.EmAndamento,
        CreatedAt = criadaEm,
        UpdatedAt = criadaEm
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

    private static object CorpoValido(string nome = "Casa Silva Revisada") => new
    {
        nome,
        endereco = "Av. Nova, 200",
        valorContratado = 300000.5m,
        dataInicio = "2026-02-01",
        dataPrevisaoTermino = "2027-01-31",
        status = "pausada"
    };

    private static HttpRequestMessage Pedido(Cenario c, HttpMethod metodo, string rota, UserRole? role, object? corpo = null)
    {
        var request = new HttpRequestMessage(metodo, rota);
        if (role is not null)
        {
            var userId = role == UserRole.Client ? c.ClienteId : c.AtorId;
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value, userId));
        }

        if (corpo is not null)
        {
            request.Content = JsonContent.Create(corpo);
        }

        return request;
    }

    private static HttpRequestMessage PedidoJson(Cenario c, HttpMethod metodo, string rota, string json, UserRole role = UserRole.Admin)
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

    private static void AssertNadaMudou(Cenario c)
    {
        Assert.Equal(0, c.Obras.Gravacoes);
        Assert.Equal(2, c.Obras.Obras.Count);
        var a = c.Obras.Obras.Single(o => o.Id == c.ObraAId);
        Assert.Equal("Casa Silva", a.Nome);
        Assert.Equal(250000m, a.ValorContratado);
        Assert.Equal(ObraStatus.EmAndamento, a.Status);
        var b = c.Obras.Obras.Single(o => o.Id == c.ObraBId);
        Assert.Equal("Predio Centro", b.Nome);
        Assert.Equal(900000m, b.ValorContratado);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- 401 / 403 / 404 ----------

    [Fact]
    public async Task Put_sem_token_retorna_401_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Pedido(c, HttpMethod.Put, $"/obras/{c.ObraAId}", null, CorpoValido())));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Post_sem_token_retorna_401_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Pedido(c, HttpMethod.Post, "/obras", null, new { nome = "Nova", valorContratado = 1m })));

        AssertNadaMudou(c);
    }

    [Theory]
    [InlineData("propria")]
    [InlineData("alheia")]
    [InlineData("inexistente")]
    public async Task Put_do_cliente_retorna_403_sem_corpo_e_sem_vazar_o_nome(string alvo)
    {
        var c = await CriarCenarioAsync();
        var id = alvo switch
        {
            "propria" => c.ObraAId,
            "alheia" => c.ObraBId,
            _ => Guid.NewGuid()
        };

        using var response = await c.Client.SendAsync(Pedido(c, HttpMethod.Put, $"/obras/{id}", UserRole.Client, CorpoValido()));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var corpo = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Casa Silva", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Predio", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("900000", corpo);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Post_do_cliente_retorna_403_e_nada_muda()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(c, HttpMethod.Post, "/obras", UserRole.Client, new { nome = "Nova", valorContratado = 1m })));

        AssertNadaMudou(c);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Put_de_obra_inexistente_retorna_404_ate_com_corpo_invalido(UserRole role)
    {
        var c = await CriarCenarioAsync();
        var rota = $"/obras/{Guid.NewGuid()}";

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(c, HttpMethod.Put, rota, role, CorpoValido())));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(c, HttpMethod.Put, rota, role, new { nome = "" })));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_com_ator_do_token_inexistente_retorna_401_sem_gravar()
    {
        var c = await CriarCenarioAsync(atorExiste: false);

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Pedido(c, HttpMethod.Put, $"/obras/{c.ObraAId}", UserRole.Admin, CorpoValido())));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Post_com_ator_do_token_inexistente_retorna_401_sem_gravar()
    {
        var c = await CriarCenarioAsync(atorExiste: false);

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Pedido(c, HttpMethod.Post, "/obras", UserRole.Admin, new { nome = "Nova", valorContratado = 1m })));

        AssertNadaMudou(c);
    }

    // ---------- 200: Admin e Master ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Put_substitui_os_campos_audita_e_nao_toca_na_outra_obra(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(c, HttpMethod.Put, $"/obras/{c.ObraAId}", role, CorpoValido()));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var raiz = json.RootElement;
        Assert.Equal(c.ObraAId, raiz.GetProperty("id").GetGuid());
        Assert.Equal("Casa Silva Revisada", raiz.GetProperty("nome").GetString());
        Assert.Equal("Av. Nova, 200", raiz.GetProperty("endereco").GetString());
        Assert.Equal(300000.5m, raiz.GetProperty("valorContratado").GetDecimal());
        Assert.Equal("2026-02-01", raiz.GetProperty("dataInicio").GetString());
        Assert.Equal("2027-01-31", raiz.GetProperty("dataPrevisaoTermino").GetString());
        Assert.Equal("Pausada", raiz.GetProperty("status").GetString());

        var a = c.Obras.Obras.Single(o => o.Id == c.ObraAId);
        Assert.Equal("Casa Silva Revisada", a.Nome);
        Assert.Equal(ObraStatus.Pausada, a.Status);

        // Isolamento: a obra B continua intacta.
        var b = c.Obras.Obras.Single(o => o.Id == c.ObraBId);
        Assert.Equal("Predio Centro", b.Nome);
        Assert.Equal(900000m, b.ValorContratado);
        Assert.Equal(ObraStatus.EmAndamento, b.Status);

        // Auditoria: ator do token, entidade obra, so os nomes dos campos alterados (nunca os valores).
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("obra_atualizada", log.Acao);
        Assert.Equal("obra", log.Entidade);
        Assert.Equal(c.ObraAId, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        using var detalhes = JsonDocument.Parse(log.Detalhes!);
        var campos = detalhes.RootElement.GetProperty("campos").EnumerateArray().Select(e => e.GetString()).ToList();
        Assert.Equal(new[] { "nome", "endereco", "valorContratado", "dataInicio", "dataPrevisaoTermino", "status" }, campos);
        Assert.DoesNotContain("Revisada", log.Detalhes);
        Assert.DoesNotContain("300000", log.Detalhes);
        Assert.DoesNotContain("Av. Nova", log.Detalhes);
    }

    [Fact]
    public async Task Put_sem_mudancas_audita_lista_vazia_de_campos()
    {
        var c = await CriarCenarioAsync();
        var corpo = new
        {
            nome = "Casa Silva",
            endereco = "Rua Original, 1",
            valorContratado = 250000m,
            dataInicio = "2026-01-10",
            dataPrevisaoTermino = "2026-12-20",
            status = "em_andamento"
        };

        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(c, HttpMethod.Put, $"/obras/{c.ObraAId}", UserRole.Admin, corpo)));

        var log = Assert.Single(c.Logs.Logs);
        using var detalhes = JsonDocument.Parse(log.Detalhes!);
        Assert.Empty(detalhes.RootElement.GetProperty("campos").EnumerateArray());
    }

    [Fact]
    public async Task Put_aceita_reduzir_o_valor_e_trocar_o_status_para_concluida_e_voltar()
    {
        var c = await CriarCenarioAsync();
        var rota = $"/obras/{c.ObraAId}";

        // Reduzir o valor contratado nao e bloqueado: os dashboards aceitam saldo negativo.
        var reduzido = new { nome = "Casa Silva", valorContratado = 1000m, status = "concluida" };
        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(c, HttpMethod.Put, rota, UserRole.Admin, reduzido)));
        var a = c.Obras.Obras.Single(o => o.Id == c.ObraAId);
        Assert.Equal(1000m, a.ValorContratado);
        Assert.Equal(ObraStatus.Concluida, a.Status);
        Assert.Null(a.Endereco);
        Assert.Null(a.DataInicio);

        var reaberto = new { nome = "Casa Silva", valorContratado = 1000m, status = "em_andamento" };
        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c, Pedido(c, HttpMethod.Put, rota, UserRole.Admin, reaberto)));
        Assert.Equal(ObraStatus.EmAndamento, c.Obras.Obras.Single(o => o.Id == c.ObraAId).Status);
        Assert.Equal(2, c.Logs.Logs.Count);
    }

    // ---------- 400 ----------

    public static TheoryData<string, string> CorposInvalidos => new()
    {
        { "nome vazio", """{"nome":"","valorContratado":10,"status":"em_andamento"}""" },
        { "nome so com espacos", """{"nome":"   ","valorContratado":10,"status":"em_andamento"}""" },
        { "nome ausente", """{"valorContratado":10,"status":"em_andamento"}""" },
        { "nome com 151 caracteres", "{\"nome\":\"" + new string('a', 151) + "\",\"valorContratado\":10,\"status\":\"em_andamento\"}" },
        { "nome com caractere de controle", """{"nome":"Casa\u0000Silva","valorContratado":10,"status":"em_andamento"}""" },
        { "endereco com 256 caracteres", "{\"nome\":\"Casa\",\"endereco\":\"" + new string('e', 256) + "\",\"valorContratado\":10,\"status\":\"em_andamento\"}" },
        { "valor zero", """{"nome":"Casa","valorContratado":0,"status":"em_andamento"}""" },
        { "valor negativo", """{"nome":"Casa","valorContratado":-5,"status":"em_andamento"}""" },
        { "valor ausente", """{"nome":"Casa","status":"em_andamento"}""" },
        { "valor com tres casas", """{"nome":"Casa","valorContratado":10.001,"status":"em_andamento"}""" },
        { "valor acima de NUMERIC(14,2)", """{"nome":"Casa","valorContratado":10000000000000,"status":"em_andamento"}""" },
        { "termino anterior ao inicio", """{"nome":"Casa","valorContratado":10,"dataInicio":"2026-05-10","dataPrevisaoTermino":"2026-05-09","status":"em_andamento"}""" },
        { "status ausente", """{"nome":"Casa","valorContratado":10}""" },
        { "status vazio", """{"nome":"Casa","valorContratado":10,"status":""}""" },
        { "status invalido", """{"nome":"Casa","valorContratado":10,"status":"cancelada"}""" },
        { "status em PascalCase", """{"nome":"Casa","valorContratado":10,"status":"EmAndamento"}""" },
        { "status numerico", """{"nome":"Casa","valorContratado":10,"status":1}""" },
        { "data malformada", """{"nome":"Casa","valorContratado":10,"dataInicio":"10/01/2026","status":"em_andamento"}""" },
        { "json quebrado", """{"nome":""" },
    };

    [Theory]
    [MemberData(nameof(CorposInvalidos))]
    public async Task Put_com_corpo_invalido_retorna_400_e_nada_muda(string caso, string json)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, PedidoJson(c, HttpMethod.Put, $"/obras/{c.ObraAId}", json));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: veio {(int)status}");
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_sem_corpo_retorna_400()
    {
        var c = await CriarCenarioAsync();

        var request = Pedido(c, HttpMethod.Put, $"/obras/{c.ObraAId}", UserRole.Admin);
        request.Content = new StringContent("", Encoding.UTF8, "application/json");

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, request));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Get_obras_do_admin_tem_ordem_estavel_com_o_mesmo_created_at()
    {
        var c = await CriarCenarioAsync();
        var mesmoInstante = DateTime.UtcNow.AddHours(1);
        var idsEsperados = new List<Guid> { Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid() };
        foreach (var id in idsEsperados)
        {
            await c.Obras.CreateAsync(NovaObra(id, "Gemea", 1000m, mesmoInstante));
        }

        idsEsperados.Sort();
        var recebidos = new List<Guid>();
        for (var pagina = 0; pagina < 3; pagina++)
        {
            using var response = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras?pageIndex={pagina}&pageSize=1", UserRole.Admin));
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var item = Assert.Single(json.RootElement.GetProperty("items").EnumerateArray());
            recebidos.Add(item.GetProperty("id").GetGuid());
        }

        Assert.Equal(idsEsperados, recebidos);
    }

    [Theory]
    [InlineData("""{"nome":"Casa","valorContratado":10000000000000}""")]
    [InlineData("""{"nome":"Casa","valorContratado":10.001}""")]
    [InlineData("""{"nome":"Casa","valorContratado":10,"endereco":"__LONGO__"}""")]
    public async Task Post_com_corpo_fora_dos_limites_do_schema_retorna_400(string json)
    {
        var c = await CriarCenarioAsync();
        json = json.Replace("__LONGO__", new string('e', 256));

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, PedidoJson(c, HttpMethod.Post, "/obras", json)));

        AssertNadaMudou(c);
    }

    // ---------- POST: 201 com Location, nasce em andamento, auditoria ----------

    [Fact]
    public async Task Post_cria_em_andamento_devolve_201_com_location_e_audita_sem_detalhes()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(c, HttpMethod.Post, "/obras", UserRole.Master,
            new { nome = "Reforma Lima", endereco = "Rua B, 2", valorContratado = 120000m, dataInicio = "2026-03-01", dataPrevisaoTermino = "2026-09-01" }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var id = json.RootElement.GetProperty("id").GetGuid();
        Assert.Equal($"/obras/{id}", response.Headers.Location?.OriginalString);
        Assert.Equal("EmAndamento", json.RootElement.GetProperty("status").GetString());
        Assert.Equal(3, c.Obras.Obras.Count);

        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("obra_criada", log.Acao);
        Assert.Equal(id, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
    }

    // ---------- GET /obras/{id} e GET /obras ----------

    [Fact]
    public async Task Get_obra_do_cliente_so_da_obra_vinculada_e_nunca_vaza_a_alheia_nem_a_inexistente()
    {
        var c = await CriarCenarioAsync();

        using var propria = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{c.ObraAId}", UserRole.Client));
        using var alheia = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{c.ObraBId}", UserRole.Client));
        using var inexistente = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{Guid.NewGuid()}", UserRole.Client));
        using var admin404 = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{Guid.NewGuid()}", UserRole.Admin));

        Assert.Equal(HttpStatusCode.OK, propria.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, alheia.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, inexistente.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, admin404.StatusCode);
        Assert.DoesNotContain("Predio", await alheia.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Get_obras_do_cliente_lista_so_as_vinculadas_com_filtro_no_sql()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, "/obras?pageIndex=0&pageSize=20", UserRole.Client));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(1, json.RootElement.GetProperty("totalItems").GetInt32());
        Assert.Equal(20, json.RootElement.GetProperty("pageSize").GetInt32());
        var item = Assert.Single(json.RootElement.GetProperty("items").EnumerateArray());
        Assert.Equal(c.ObraAId, item.GetProperty("id").GetGuid());
        Assert.DoesNotContain("Predio", json.RootElement.GetRawText(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Get_obras_do_admin_lista_todas_paginadas()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, "/obras?pageIndex=1&pageSize=1", UserRole.Admin));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(2, json.RootElement.GetProperty("totalItems").GetInt32());
        Assert.Single(json.RootElement.GetProperty("items").EnumerateArray());
    }

    [Theory]
    [InlineData("/obras?pageIndex=-1")]
    [InlineData("/obras?pageSize=0")]
    [InlineData("/obras?pageSize=101")]
    public async Task Get_obras_com_paginacao_invalida_retorna_400_para_todos_os_perfis(string rota)
    {
        var c = await CriarCenarioAsync();

        foreach (var role in new[] { UserRole.Client, UserRole.Admin, UserRole.Master })
        {
            Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(c, HttpMethod.Get, rota, role)));
        }
    }

    /// <summary>
    /// A resposta de obra e a mesma para todos os perfis e so tem valores contratados/previstos: nenhum campo de custo real,
    /// margem, lucro ou saldo gasto pode existir no tipo (por reflexao), senao vazaria para o Client.
    /// </summary>
    [Fact]
    public void ObraResponse_nao_tem_campo_de_custo_ou_margem()
    {
        var proibidos = new[] { "custo", "margem", "lucro", "despesa", "gasto", "rentabilidade" };

        var nomes = typeof(ObraResponse).GetProperties().Select(p => p.Name).ToList();

        foreach (var nome in nomes)
        {
            Assert.DoesNotContain(proibidos, p => nome.Contains(p, StringComparison.OrdinalIgnoreCase));
        }

        // ClienteNome e o nome do contratante (texto informativo), nao custo nem margem: o Client pode ve-lo.
        Assert.Equal(
            new[] { "Id", "Nome", "Endereco", "ValorContratado", "DataInicio", "DataPrevisaoTermino", "Status", "CreatedAt", "ClienteNome" },
            nomes);
    }

    // ---------- clienteNome (schema 013): texto livre e informativo, nao concede acesso ----------

    private const string LimiteCliente = "Cliente Limite ";

    private static string Cliente150() => (LimiteCliente + new string('x', 150)).Substring(0, 150);

    /// <summary>Corpo do PUT igual ao estado original da obra A (nada muda), mais o trecho opcional de clienteNome.</summary>
    private static string CorpoOriginalJson(string trechoCliente = "") =>
        "{\"nome\":\"Casa Silva\",\"endereco\":\"Rua Original, 1\",\"valorContratado\":250000,\"dataInicio\":\"2026-01-10\","
        + "\"dataPrevisaoTermino\":\"2026-12-20\",\"status\":\"em_andamento\"" + trechoCliente + "}";

    private static List<string?> CamposDoLog(FakeLogAuditoriaRepository logs)
    {
        var log = Assert.Single(logs.Logs);
        using var detalhes = JsonDocument.Parse(log.Detalhes!);
        return detalhes.RootElement.GetProperty("campos").EnumerateArray().Select(e => e.GetString()).ToList();
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Post_grava_e_devolve_clienteNome_aparado_com_acentos_e_audita_sem_detalhes(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(c, HttpMethod.Post, "/obras", role,
            new { nome = "Reforma Lima", valorContratado = 1m, clienteNome = "  João & Maria Silva — Construções Ltda  " }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("João & Maria Silva — Construções Ltda", json.RootElement.GetProperty("clienteNome").GetString());
        var id = json.RootElement.GetProperty("id").GetGuid();
        Assert.Equal("João & Maria Silva — Construções Ltda", c.Obras.Obras.Single(o => o.Id == id).ClienteNome);

        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("obra_criada", log.Acao);
        Assert.Null(log.Detalhes);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Post_sem_cliente_vazio_ou_so_espacos_grava_null(string? cliente)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(c, HttpMethod.Post, "/obras", UserRole.Admin,
            new { nome = "Reforma Lima", valorContratado = 1m, clienteNome = cliente }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("clienteNome").ValueKind);
        var id = json.RootElement.GetProperty("id").GetGuid();
        Assert.Null(c.Obras.Obras.Single(o => o.Id == id).ClienteNome);
    }

    [Fact]
    public async Task Post_sem_a_propriedade_clienteNome_continua_valido_e_grava_null()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(
            PedidoJson(c, HttpMethod.Post, "/obras", """{"nome":"Reforma Lima","valorContratado":1}"""));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("clienteNome").ValueKind);
    }

    [Fact]
    public async Task Post_aceita_150_caracteres_e_150_apos_aparar_e_recusa_151()
    {
        var c = await CriarCenarioAsync();
        var cliente150 = Cliente150();

        Assert.Equal(150, cliente150.Length);
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(c, HttpMethod.Post, "/obras", UserRole.Admin,
            new { nome = "A", valorContratado = 1m, clienteNome = cliente150 })));
        // Espacos nas pontas nao contam: o limite vale depois de aparar.
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(c, HttpMethod.Post, "/obras", UserRole.Admin,
            new { nome = "B", valorContratado = 1m, clienteNome = "  " + cliente150 + "  " })));
        Assert.All(c.Obras.Obras.Where(o => o.Nome is "A" or "B"), o => Assert.Equal(cliente150, o.ClienteNome));

        var gravacoes = c.Obras.Gravacoes;
        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c, Pedido(c, HttpMethod.Post, "/obras", UserRole.Admin,
            new { nome = "C", valorContratado = 1m, clienteNome = cliente150 + "y" })));
        Assert.Equal(gravacoes, c.Obras.Gravacoes);
    }

    [Theory]
    [InlineData("A\\u0000B")]
    [InlineData("A\\nB")]
    [InlineData("\\n")]
    [InlineData("A\\tB")]
    [InlineData("\\u202Eevil")]
    [InlineData("x\\u2066y\\u2069")]
    [InlineData("a\\u200Fb")]
    [InlineData("a\\u200Eb")]
    [InlineData("a\\u061Cb")]
    public async Task Post_com_clienteNome_com_controle_ou_bidi_retorna_400_e_nada_muda(string cliente)
    {
        var c = await CriarCenarioAsync();
        var json = "{\"nome\":\"Reforma\",\"valorContratado\":1,\"clienteNome\":\"" + cliente + "\"}";

        using var response = await c.Client.SendAsync(PedidoJson(c, HttpMethod.Post, "/obras", json));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("clienteNome", await response.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_substitui_clienteNome_devolve_normalizado_e_audita_so_o_nome_do_campo()
    {
        var c = await CriarCenarioAsync();
        c.Obras.Obras.Single(o => o.Id == c.ObraAId).ClienteNome = "Cliente Antigo SA";

        using var response = await c.Client.SendAsync(PedidoJson(c, HttpMethod.Put, $"/obras/{c.ObraAId}",
            CorpoOriginalJson(",\"clienteNome\":\"  Construtora Ação Nova Ltda  \"")));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Construtora Ação Nova Ltda", json.RootElement.GetProperty("clienteNome").GetString());
        Assert.Equal("Construtora Ação Nova Ltda", c.Obras.Obras.Single(o => o.Id == c.ObraAId).ClienteNome);

        // Auditoria: so o NOME do campo, nunca o valor (nem o antigo, nem o novo).
        Assert.Equal(new[] { "clienteNome" }, CamposDoLog(c.Logs));
        var log = c.Logs.Logs.Single();
        Assert.DoesNotContain("Construtora", log.Detalhes);
        Assert.DoesNotContain("Antigo", log.Detalhes);

        // A outra obra continua intacta.
        Assert.Null(c.Obras.Obras.Single(o => o.Id == c.ObraBId).ClienteNome);
    }

    [Theory]
    [InlineData("")]
    [InlineData(",\"clienteNome\":null")]
    [InlineData(",\"clienteNome\":\"\"")]
    [InlineData(",\"clienteNome\":\"   \"")]
    public async Task Put_com_clienteNome_ausente_null_vazio_ou_espacos_limpa_o_campo(string trecho)
    {
        var c = await CriarCenarioAsync();
        c.Obras.Obras.Single(o => o.Id == c.ObraAId).ClienteNome = "Cliente Antigo SA";

        using var response = await c.Client.SendAsync(
            PedidoJson(c, HttpMethod.Put, $"/obras/{c.ObraAId}", CorpoOriginalJson(trecho)));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("clienteNome").ValueKind);
        Assert.Null(c.Obras.Obras.Single(o => o.Id == c.ObraAId).ClienteNome);
        Assert.Equal(new[] { "clienteNome" }, CamposDoLog(c.Logs));
    }

    [Fact]
    public async Task Put_com_o_mesmo_cliente_apos_normalizar_nao_lista_o_campo()
    {
        var c = await CriarCenarioAsync();
        c.Obras.Obras.Single(o => o.Id == c.ObraAId).ClienteNome = "Mesmo Cliente";

        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c,
            PedidoJson(c, HttpMethod.Put, $"/obras/{c.ObraAId}", CorpoOriginalJson(",\"clienteNome\":\"  Mesmo Cliente  \""))));

        Assert.Empty(CamposDoLog(c.Logs));
    }

    [Fact]
    public async Task Put_aceita_150_caracteres_e_recusa_151_sem_alterar_nada()
    {
        var c = await CriarCenarioAsync();
        var cliente150 = Cliente150();

        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c,
            PedidoJson(c, HttpMethod.Put, $"/obras/{c.ObraAId}", CorpoOriginalJson(",\"clienteNome\":\"" + cliente150 + "\""))));
        Assert.Equal(cliente150, c.Obras.Obras.Single(o => o.Id == c.ObraAId).ClienteNome);

        Assert.Equal(HttpStatusCode.BadRequest, await EnviarAsync(c,
            PedidoJson(c, HttpMethod.Put, $"/obras/{c.ObraAId}", CorpoOriginalJson(",\"clienteNome\":\"" + cliente150 + "y\""))));
        Assert.Equal(cliente150, c.Obras.Obras.Single(o => o.Id == c.ObraAId).ClienteNome);
        Assert.Equal(1, c.Obras.Gravacoes);
        Assert.Single(c.Logs.Logs);
    }

    [Theory]
    [InlineData("A\\u0000B")]
    [InlineData("A\\nB")]
    [InlineData("\\u202Eevil")]
    [InlineData("x\\u2066y\\u2069")]
    [InlineData("a\\u200Fb")]
    public async Task Put_com_clienteNome_com_controle_ou_bidi_retorna_400_e_nada_muda(string cliente)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(PedidoJson(c, HttpMethod.Put, $"/obras/{c.ObraAId}",
            CorpoOriginalJson(",\"clienteNome\":\"" + cliente + "\"")));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Put_de_obra_inexistente_com_clienteNome_invalido_continua_404_antes_do_corpo()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, PedidoJson(c, HttpMethod.Put, $"/obras/{Guid.NewGuid()}",
            CorpoOriginalJson(",\"clienteNome\":\"A\\u0000B\""))));

        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Cliente_Client_nao_consegue_definir_clienteNome_no_POST_nem_no_PUT()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(c, HttpMethod.Post, "/obras", UserRole.Client,
            new { nome = "Nova", valorContratado = 1m, clienteNome = "Eu mesmo" })));
        Assert.Equal(HttpStatusCode.Forbidden, await EnviarAsync(c, Pedido(c, HttpMethod.Put, $"/obras/{c.ObraBId}", UserRole.Client,
            new { nome = "Predio Centro", valorContratado = 900000m, status = "em_andamento", clienteNome = "Eu mesmo" })));
        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Pedido(c, HttpMethod.Put, $"/obras/{c.ObraBId}", null,
            new { nome = "Predio Centro", valorContratado = 900000m, status = "em_andamento", clienteNome = "Anonimo" })));

        AssertNadaMudou(c);
        Assert.All(c.Obras.Obras, o => Assert.Null(o.ClienteNome));
    }

    [Fact]
    public async Task Texto_do_clienteNome_nao_concede_acesso_a_ninguem()
    {
        var c = await CriarCenarioAsync();
        // Um Client SEM vinculo com a obra, cujo "nome" e o mesmo texto informado no campo.
        var semVinculoId = Guid.NewGuid();
        Assert.Equal(HttpStatusCode.OK, await EnviarAsync(c,
            PedidoJson(c, HttpMethod.Put, $"/obras/{c.ObraAId}", CorpoOriginalJson(",\"clienteNome\":\"Usuario\""))));

        var token = TestTokens.For(UserRole.Client, semVinculoId);
        using var detalhe = new HttpRequestMessage(HttpMethod.Get, $"/obras/{c.ObraAId}");
        detalhe.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var lista = new HttpRequestMessage(HttpMethod.Get, "/obras?pageIndex=0&pageSize=20");
        lista.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        using var respDetalhe = await c.Client.SendAsync(detalhe);
        using var respLista = await c.Client.SendAsync(lista);

        Assert.Equal(HttpStatusCode.Forbidden, respDetalhe.StatusCode);
        Assert.DoesNotContain("Usuario", await respDetalhe.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, respLista.StatusCode);
        using var json = JsonDocument.Parse(await respLista.Content.ReadAsStringAsync());
        Assert.Equal(0, json.RootElement.GetProperty("totalItems").GetInt32());
        Assert.Empty(json.RootElement.GetProperty("items").EnumerateArray());
    }

    [Fact]
    public async Task Get_detalhe_devolve_clienteNome_para_Admin_e_para_o_Client_da_propria_obra_e_nunca_o_da_alheia()
    {
        var c = await CriarCenarioAsync();
        c.Obras.Obras.Single(o => o.Id == c.ObraAId).ClienteNome = "Construtora Alfa Ltda";
        c.Obras.Obras.Single(o => o.Id == c.ObraBId).ClienteNome = "Construtora Beta Secreta";

        using var admin = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{c.ObraAId}", UserRole.Admin));
        using var master = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{c.ObraBId}", UserRole.Master));
        using var propria = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{c.ObraAId}", UserRole.Client));
        using var alheia = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{c.ObraBId}", UserRole.Client));
        using var inexistente = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{Guid.NewGuid()}", UserRole.Client));
        using var semToken = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, $"/obras/{c.ObraAId}", null));

        Assert.Equal("Construtora Alfa Ltda", await ClienteNomeAsync(admin));
        Assert.Equal("Construtora Beta Secreta", await ClienteNomeAsync(master));
        Assert.Equal("Construtora Alfa Ltda", await ClienteNomeAsync(propria));
        Assert.Equal(HttpStatusCode.Forbidden, alheia.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, inexistente.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, semToken.StatusCode);
        Assert.DoesNotContain("Beta", await alheia.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Get_lista_devolve_clienteNome_ou_null_para_Admin_e_so_o_da_obra_vinculada_para_o_Client()
    {
        var c = await CriarCenarioAsync();
        c.Obras.Obras.Single(o => o.Id == c.ObraAId).ClienteNome = "Construtora Alfa Ltda";
        // A obra B fica sem cliente (null) para o Admin; um nome de B nunca pode aparecer para o Client da obra A.

        using var admin = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, "/obras?pageIndex=0&pageSize=20", UserRole.Admin));
        using var cliente = await c.Client.SendAsync(Pedido(c, HttpMethod.Get, "/obras?pageIndex=0&pageSize=20", UserRole.Client));

        Assert.Equal(HttpStatusCode.OK, admin.StatusCode);
        using var jsonAdmin = JsonDocument.Parse(await admin.Content.ReadAsStringAsync());
        var itens = jsonAdmin.RootElement.GetProperty("items").EnumerateArray().ToList();
        Assert.Equal(2, itens.Count);
        Assert.Equal("Construtora Alfa Ltda", itens.Single(i => i.GetProperty("id").GetGuid() == c.ObraAId).GetProperty("clienteNome").GetString());
        Assert.Equal(JsonValueKind.Null, itens.Single(i => i.GetProperty("id").GetGuid() == c.ObraBId).GetProperty("clienteNome").ValueKind);

        Assert.Equal(HttpStatusCode.OK, cliente.StatusCode);
        using var jsonCliente = JsonDocument.Parse(await cliente.Content.ReadAsStringAsync());
        var item = Assert.Single(jsonCliente.RootElement.GetProperty("items").EnumerateArray());
        Assert.Equal(c.ObraAId, item.GetProperty("id").GetGuid());
        Assert.Equal("Construtora Alfa Ltda", item.GetProperty("clienteNome").GetString());
        Assert.DoesNotContain("Predio", jsonCliente.RootElement.GetRawText(), StringComparison.OrdinalIgnoreCase);
    }

    private static async Task<string?> ClienteNomeAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("clienteNome").GetString();
    }

    /// <summary>
    /// O texto do cliente nao pode arrastar custo ou margem para as respostas que o Client ve: o cabecalho do dashboard e a obra
    /// so ganharam <c>ClienteNome</c>, e nenhum tipo alcancavel a partir deles tem nome de custo/margem/lucro.
    /// </summary>
    [Fact]
    public void DTOs_vistos_pelo_Client_ganharam_so_ClienteNome_e_continuam_sem_tipos_administrativos()
    {
        var proibidos = new[] { "custo", "margem", "lucro", "despesa", "gasto", "rentabilidade", "financeiro", "peso" };

        foreach (var tipo in new[] { typeof(ObraResponse), typeof(KhazObras.Application.Dtos.Dashboard.DashboardObraResponse) })
        {
            var nomes = tipo.GetProperties().Select(p => p.Name).ToList();
            Assert.Contains("ClienteNome", nomes);
            Assert.Equal(typeof(string), tipo.GetProperty("ClienteNome")!.PropertyType);
            foreach (var nome in nomes)
            {
                Assert.DoesNotContain(proibidos, p => nome.Contains(p, StringComparison.OrdinalIgnoreCase));
            }
        }

        Assert.Equal(
            new[] { "Id", "Nome", "DataInicio", "DataPrevisaoTermino", "Status", "ClienteNome" },
            typeof(KhazObras.Application.Dtos.Dashboard.DashboardObraResponse).GetProperties().Select(p => p.Name).ToArray());
    }
}
