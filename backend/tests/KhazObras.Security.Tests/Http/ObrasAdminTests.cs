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

    private static Obra NovaObra(Guid id, string nome, decimal valor, DateTime criadaEm) => new()
    {
        Id = id,
        Nome = nome,
        Endereco = "Rua Original, 1",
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

        Assert.Equal(
            new[] { "Id", "Nome", "Endereco", "ValorContratado", "DataInicio", "DataPrevisaoTermino", "Status", "CreatedAt" },
            nomes);
    }
}
