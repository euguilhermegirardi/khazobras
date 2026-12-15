using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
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
/// Modulo Administracao (SPEC secao 6 item 21): empresa (linha unica) e equipe fixa, pipeline HTTP real com
/// repositorios em memoria. Politica AdminOrMaster em todas as rotas (401 sem token, 403 Client, nada muda),
/// upsert da empresa, validacoes (400), 404 de colaborador inexistente (antes do corpo), auditoria sem dado
/// pessoal e o custo interno (valorDiaria) fora do alcance do cliente.
/// </summary>
public sealed class AdministracaoAdminTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public AdministracaoAdminTests(ApiFactory factory) => _factory = factory;

    private sealed record Cenario(
        HttpClient Client,
        FakeEmpresaRepository Empresa,
        FakeEquipeRepository Equipe,
        FakeLogAuditoriaRepository Logs,
        Guid AtorId,
        Guid MembroId);

    /// <summary>Equipe com um colaborador existente ("Joao", diaria 200,00) e empresa ainda nao cadastrada.</summary>
    private async Task<Cenario> CriarCenarioAsync()
    {
        var empresa = new FakeEmpresaRepository();
        var equipe = new FakeEquipeRepository();
        var logs = new FakeLogAuditoriaRepository();

        var membroId = Guid.NewGuid();
        await equipe.CreateAsync(new EquipeMembro
        {
            Id = membroId,
            Nome = "Joao",
            Funcao = "Pedreiro",
            Contato = "joao@example.com",
            ValorDiaria = 200.00m,
            Status = EquipeMembroStatus.Ativo,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

        // O ator existe no banco (PUT /empresa confere; token de usuario inexistente = 401).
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
                services.AddSingleton<IEmpresaRepository>(empresa);
                services.AddSingleton<IEquipeRepository>(equipe);
                services.AddSingleton<ILogAuditoriaRepository>(logs);
                services.AddSingleton<IUserRepository>(usuarios);
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario(client, empresa, equipe, logs, atorId, membroId);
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

    private static async Task<HttpStatusCode> EnviarAsync(Cenario c, HttpRequestMessage request)
    {
        using var response = await c.Client.SendAsync(request);
        return response.StatusCode;
    }

    private static object EmpresaValida(string nome = "Khaz Engenharia") => new
    {
        nome,
        cnpjCpf = "12.345.678/0001-95",
        engenheiroResponsavel = "Maria Souza",
        crea = "CREA-SP 123456",
        telefone = "(11) 4002-8922",
        email = "contato@khaz.example.com",
        endereco = "Rua A, 100 - Sao Paulo/SP"
    };

    // ---------- 401 / 403 em todas as rotas ----------

    private static HttpRequestMessage Rota(string nome, Cenario c, UserRole? role) => nome switch
    {
        "GET empresa" => Pedido(HttpMethod.Get, "/empresa", role, c.AtorId),
        "PUT empresa" => Pedido(HttpMethod.Put, "/empresa", role, c.AtorId, EmpresaValida()),
        "GET equipe" => Pedido(HttpMethod.Get, "/equipe", role, c.AtorId),
        "POST equipe" => Pedido(HttpMethod.Post, "/equipe", role, c.AtorId, new { nome = "Novo", valorDiaria = 100m }),
        "PUT equipe" => Pedido(HttpMethod.Put, $"/equipe/{c.MembroId}", role, c.AtorId, new { nome = "Alterado", status = "inativo" }),
        "DELETE equipe" => Pedido(HttpMethod.Delete, $"/equipe/{c.MembroId}", role, c.AtorId),
        _ => throw new ArgumentOutOfRangeException(nameof(nome))
    };

    [Theory]
    [InlineData("GET empresa")]
    [InlineData("PUT empresa")]
    [InlineData("GET equipe")]
    [InlineData("POST equipe")]
    [InlineData("PUT equipe")]
    [InlineData("DELETE equipe")]
    public async Task Sem_token_retorna_401_e_nada_muda(string rota)
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, await EnviarAsync(c, Rota(rota, c, role: null)));

        AssertNadaMudou(c);
    }

    [Theory]
    [InlineData("GET empresa")]
    [InlineData("PUT empresa")]
    [InlineData("GET equipe")]
    [InlineData("POST equipe")]
    [InlineData("PUT equipe")]
    [InlineData("DELETE equipe")]
    public async Task Cliente_recebe_403_sem_corpo_e_nada_muda(string rota)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Rota(rota, c, UserRole.Client));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var corpo = await response.Content.ReadAsStringAsync();
        // O custo interno nunca chega ao cliente, nem em mensagem de erro.
        Assert.DoesNotContain("valorDiaria", corpo, StringComparison.OrdinalIgnoreCase);
        AssertNadaMudou(c);
    }

    [Fact]
    public async Task Cliente_nao_le_a_equipe_nem_a_empresa()
    {
        var c = await CriarCenarioAsync();

        using var equipe = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/equipe", UserRole.Client, c.AtorId));
        using var empresa = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/empresa", UserRole.Client, c.AtorId));

        Assert.Equal(HttpStatusCode.Forbidden, equipe.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, empresa.StatusCode);
        Assert.DoesNotContain("valorDiaria", await equipe.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
    }

    private static void AssertNadaMudou(Cenario c)
    {
        Assert.Equal(0, c.Empresa.Gravacoes);
        var membro = Assert.Single(c.Equipe.Membros);
        Assert.Equal(c.MembroId, membro.Id);
        Assert.Equal("Joao", membro.Nome);
        Assert.Equal(EquipeMembroStatus.Ativo, membro.Status);
        Assert.Equal(200.00m, membro.ValorDiaria);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- Empresa ----------

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Empresa_ainda_nao_cadastrada_devolve_200_vazio_sem_404(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/empresa", role, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var raiz = json.RootElement;
        Assert.Equal(string.Empty, raiz.GetProperty("nome").GetString());
        Assert.Equal(JsonValueKind.Null, raiz.GetProperty("updatedAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, raiz.GetProperty("cnpjCpf").ValueKind);
        Assert.Equal(0, c.Empresa.Gravacoes);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Put_empresa_primeira_vez_cria_e_segunda_atualiza_a_mesma_linha(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var primeira = await c.Client.SendAsync(Pedido(HttpMethod.Put, "/empresa", role, c.AtorId, EmpresaValida()));
        Assert.Equal(HttpStatusCode.OK, primeira.StatusCode);
        using (var json = JsonDocument.Parse(await primeira.Content.ReadAsStringAsync()))
        {
            Assert.Equal("Khaz Engenharia", json.RootElement.GetProperty("nome").GetString());
            Assert.Equal("12.345.678/0001-95", json.RootElement.GetProperty("cnpjCpf").GetString());
            Assert.NotEqual(JsonValueKind.Null, json.RootElement.GetProperty("updatedAt").ValueKind);
        }

        Assert.NotNull(c.Empresa.Atual);
        Assert.Equal(c.AtorId, c.Empresa.Atual!.UpdatedBy);

        using var segunda = await c.Client.SendAsync(Pedido(HttpMethod.Put, "/empresa", role, c.AtorId, new { nome = "Khaz Obras", telefone = "11 99999-0000" }));
        Assert.Equal(HttpStatusCode.OK, segunda.StatusCode);

        // Substituicao completa: campo omitido na segunda gravacao fica vazio.
        using var lida = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/empresa", role, c.AtorId));
        using var lidaJson = JsonDocument.Parse(await lida.Content.ReadAsStringAsync());
        Assert.Equal("Khaz Obras", lidaJson.RootElement.GetProperty("nome").GetString());
        Assert.Equal("11 99999-0000", lidaJson.RootElement.GetProperty("telefone").GetString());
        Assert.Equal(JsonValueKind.Null, lidaJson.RootElement.GetProperty("cnpjCpf").ValueKind);
        Assert.Equal(2, c.Empresa.Gravacoes);
    }

    [Theory]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Put_empresa_com_token_de_usuario_inexistente_retorna_401_e_nao_grava(UserRole role)
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, "/empresa", role, Guid.NewGuid(), EmpresaValida()));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(0, c.Empresa.Gravacoes);
        Assert.Null(c.Empresa.Atual);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Put_empresa_audita_sem_dados_da_empresa()
    {
        var c = await CriarCenarioAsync();

        await EnviarAsync(c, Pedido(HttpMethod.Put, "/empresa", UserRole.Admin, c.AtorId, EmpresaValida()));
        await EnviarAsync(c, Pedido(HttpMethod.Put, "/empresa", UserRole.Admin, c.AtorId, EmpresaValida("Outro nome")));

        Assert.Equal(2, c.Logs.Logs.Count);
        Assert.All(c.Logs.Logs, l =>
        {
            Assert.Equal("empresa_atualizada", l.Acao);
            Assert.Equal("empresa", l.Entidade);
            Assert.Equal(c.AtorId, l.UserId);
            Assert.DoesNotContain("Khaz", l.Detalhes ?? string.Empty);
            Assert.DoesNotContain("12.345", l.Detalhes ?? string.Empty);
            Assert.DoesNotContain("example.com", l.Detalhes ?? string.Empty);
        });
        Assert.Contains("true", c.Logs.Logs[0].Detalhes);
        Assert.Contains("false", c.Logs.Logs[1].Detalhes);
    }

    [Fact]
    public async Task Put_empresa_apara_espacos_e_campos_vazios_viram_nulos()
    {
        var c = await CriarCenarioAsync();
        var corpo = new { nome = "  Khaz  ", cnpjCpf = "   ", email = "", telefone = " 11 4002-8922 " };

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, "/empresa", UserRole.Admin, c.AtorId, corpo));

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal("Khaz", c.Empresa.Atual!.Nome);
        Assert.Null(c.Empresa.Atual.CnpjCpf);
        Assert.Null(c.Empresa.Atual.Email);
        Assert.Equal("11 4002-8922", c.Empresa.Atual.Telefone);
    }

    [Theory]
    [InlineData("12.345.678/0001-95")]
    [InlineData("12345678000195")]
    [InlineData("123.456.789-09")]
    [InlineData("12345678909")]
    public async Task Put_empresa_aceita_cnpj_e_cpf_com_ou_sem_pontuacao(string documento)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, "/empresa", UserRole.Admin, c.AtorId, new { nome = "Khaz", cnpjCpf = documento }));

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(documento, c.Empresa.Atual!.CnpjCpf);
    }

    public static TheoryData<string, object> EmpresasInvalidas => new()
    {
        { "sem nome", new { cnpjCpf = "12345678909" } },
        { "nome vazio", new { nome = "   " } },
        { "nome com 151 caracteres", new { nome = new string('a', 151) } },
        { "nome com caractere de controle", new { nome = "Khaz\u0000" } },
        { "e-mail invalido", new { nome = "Khaz", email = "isso-nao-e-email" } },
        { "e-mail com 256 caracteres", new { nome = "Khaz", email = new string('a', 250) + "@x.com" } },
        { "documento curto", new { nome = "Khaz", cnpjCpf = "12345" } },
        { "documento com letras", new { nome = "Khaz", cnpjCpf = "1234567890A" } },
        { "documento com 21 caracteres", new { nome = "Khaz", cnpjCpf = "12345678000195123456 " } },
        { "engenheiro com 151 caracteres", new { nome = "Khaz", engenheiroResponsavel = new string('a', 151) } },
        { "crea com 31 caracteres", new { nome = "Khaz", crea = new string('1', 31) } },
        { "telefone com 31 caracteres", new { nome = "Khaz", telefone = new string('1', 31) } },
        { "endereco com 301 caracteres", new { nome = "Khaz", endereco = new string('a', 301) } },
        { "endereco com caractere de controle", new { nome = "Khaz", endereco = "Rua\nA" } },
        { "email com CRLF (injecao de cabecalho)", new { nome = "Khaz", email = "a@x.com\r\nBcc: b@x.com" } },
        { "email com CR no meio", new { nome = "Khaz", email = "a@x.com\rb" } },
        { "cnpj com quebra de linha", new { nome = "Khaz", cnpjCpf = "12345678\n000195" } },
        { "cnpj com tabulacao", new { nome = "Khaz", cnpjCpf = "12345678\t000195" } },
        { "cnpj com quebra de linha no fim", new { nome = "Khaz", cnpjCpf = "12345678000195\n" } },
    };

    [Theory]
    [MemberData(nameof(EmpresasInvalidas))]
    public async Task Put_empresa_invalida_retorna_400_e_nao_grava(string caso, object corpo)
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, "/empresa", UserRole.Admin, c.AtorId, corpo));

        Assert.True(status == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)status}");
        Assert.Equal(0, c.Empresa.Gravacoes);
        Assert.Empty(c.Logs.Logs);
    }

    [Fact]
    public async Task Put_empresa_aceita_limites_maximos()
    {
        var c = await CriarCenarioAsync();
        var corpo = new
        {
            nome = new string('a', 150),
            cnpjCpf = "12.345.678/0001-95",
            engenheiroResponsavel = new string('b', 150),
            crea = new string('1', 30),
            telefone = new string('2', 30),
            email = new string('c', 243) + "@x.com",
            endereco = new string('d', 300)
        };

        var status = await EnviarAsync(c, Pedido(HttpMethod.Put, "/empresa", UserRole.Master, c.AtorId, corpo));

        Assert.Equal(HttpStatusCode.OK, status);
    }

    // ---------- Equipe: criar ----------

    [Fact]
    public async Task Post_equipe_retorna_201_com_status_ativo_por_padrao_e_audita_so_o_id()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Post, "/equipe", UserRole.Admin, c.AtorId,
            new { nome = "  Maria  ", funcao = "Mestre de obras", contato = "11 90000-0000", valorDiaria = 350.5m }));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var raiz = json.RootElement;
        var id = raiz.GetProperty("id").GetGuid();
        Assert.Equal($"/equipe/{id}", response.Headers.Location!.OriginalString);
        Assert.Equal("Maria", raiz.GetProperty("nome").GetString());
        Assert.Equal("Ativo", raiz.GetProperty("status").GetString());
        Assert.Equal(350.5m, raiz.GetProperty("valorDiaria").GetDecimal());

        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("equipe_criada", log.Acao);
        Assert.Equal("equipe_membro", log.Entidade);
        Assert.Equal(id, log.EntidadeId);
        Assert.Equal(c.AtorId, log.UserId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Post_equipe_aceita_diaria_zero_ausente_e_status_inativo()
    {
        var c = await CriarCenarioAsync();

        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/equipe", UserRole.Master, c.AtorId, new { nome = "Zero", valorDiaria = 0m })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/equipe", UserRole.Master, c.AtorId, new { nome = "Sem valor" })));
        Assert.Equal(HttpStatusCode.Created, await EnviarAsync(c, Pedido(HttpMethod.Post, "/equipe", UserRole.Master, c.AtorId, new { nome = "Parado", status = "inativo" })));

        Assert.Equal(0m, c.Equipe.Membros.Single(m => m.Nome == "Zero").ValorDiaria);
        Assert.Null(c.Equipe.Membros.Single(m => m.Nome == "Sem valor").ValorDiaria);
        Assert.Equal(EquipeMembroStatus.Inativo, c.Equipe.Membros.Single(m => m.Nome == "Parado").Status);
    }

    public static TheoryData<string, string> EquipeInvalida => new()
    {
        { "sem nome", """{ "funcao": "Pedreiro" }""" },
        { "nome vazio", """{ "nome": "  " }""" },
        { "nome com 151 caracteres", $$"""{ "nome": "{{new string('a', 151)}}" }""" },
        { "funcao com 101 caracteres", $$"""{ "nome": "A", "funcao": "{{new string('a', 101)}}" }""" },
        { "contato com 151 caracteres", $$"""{ "nome": "A", "contato": "{{new string('a', 151)}}" }""" },
        { "diaria negativa", """{ "nome": "A", "valorDiaria": -0.01 }""" },
        { "diaria com 3 casas", """{ "nome": "A", "valorDiaria": 10.001 }""" },
        { "diaria acima do limite", """{ "nome": "A", "valorDiaria": 10000000000.00 }""" },
        { "status invalido", """{ "nome": "A", "status": "suspenso" }""" },
        { "status numerico", """{ "nome": "A", "status": "0" }""" },
    };

    [Theory]
    [MemberData(nameof(EquipeInvalida))]
    public async Task Post_equipe_invalido_retorna_400_e_nao_grava(string caso, string json)
    {
        var c = await CriarCenarioAsync();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/equipe")
        {
            Content = new StringContent(json, System.Text.Encoding.UTF8, "application/json")
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(UserRole.Admin, c.AtorId));

        using var response = await c.Client.SendAsync(request);

        Assert.True(response.StatusCode == HttpStatusCode.BadRequest, $"{caso}: esperado 400, veio {(int)response.StatusCode}");
        Assert.Single(c.Equipe.Membros);
        Assert.Empty(c.Logs.Logs);
    }

    // ---------- Equipe: listar ----------

    [Fact]
    public async Task Get_equipe_lista_ordenada_por_nome_com_valor_da_diaria_para_admin()
    {
        var c = await CriarCenarioAsync();
        await EnviarAsync(c, Pedido(HttpMethod.Post, "/equipe", UserRole.Admin, c.AtorId, new { nome = "Ana" }));
        await EnviarAsync(c, Pedido(HttpMethod.Post, "/equipe", UserRole.Admin, c.AtorId, new { nome = "Zeca" }));

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Get, "/equipe", UserRole.Admin, c.AtorId));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var nomes = json.RootElement.EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToList();
        Assert.Equal(["Ana", "Joao", "Zeca"], nomes);
        var joao = json.RootElement.EnumerateArray().Single(e => e.GetProperty("nome").GetString() == "Joao");
        Assert.Equal(200.00m, joao.GetProperty("valorDiaria").GetDecimal());
    }

    // ---------- Equipe: atualizar ----------

    [Fact]
    public async Task Put_equipe_atualiza_audita_e_devolve_200()
    {
        var c = await CriarCenarioAsync();

        using var response = await c.Client.SendAsync(Pedido(HttpMethod.Put, $"/equipe/{c.MembroId}", UserRole.Admin, c.AtorId,
            new { nome = "Joao Silva", funcao = "Encarregado", valorDiaria = 250m, status = "inativo" }));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Joao Silva", json.RootElement.GetProperty("nome").GetString());
        Assert.Equal("Inativo", json.RootElement.GetProperty("status").GetString());

        var membro = Assert.Single(c.Equipe.Membros);
        Assert.Equal(250m, membro.ValorDiaria);
        Assert.Null(membro.Contato); // substituicao completa
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("equipe_atualizada", log.Acao);
        Assert.Equal(c.MembroId, log.EntidadeId);
        Assert.Null(log.Detalhes);
    }

    [Fact]
    public async Task Put_equipe_inexistente_retorna_404_mesmo_com_corpo_invalido()
    {
        var c = await CriarCenarioAsync();
        var corpoValido = new { nome = "X", status = "ativo" };

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"/equipe/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, corpoValido)));
        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Put, $"/equipe/{Guid.NewGuid()}", UserRole.Admin, c.AtorId, new { nome = "" })));

        AssertNadaMudou(c);
    }

    [Theory]
    [InlineData("""{ "nome": "Joao" }""")]
    [InlineData("""{ "nome": "", "status": "ativo" }""")]
    [InlineData("""{ "nome": "Joao", "status": "outro" }""")]
    [InlineData("""{ "nome": "Joao", "status": "ativo", "valorDiaria": -1 }""")]
    public async Task Put_equipe_invalido_retorna_400_e_nao_altera(string json)
    {
        var c = await CriarCenarioAsync();
        using var request = new HttpRequestMessage(HttpMethod.Put, $"/equipe/{c.MembroId}")
        {
            Content = new StringContent(json, System.Text.Encoding.UTF8, "application/json")
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(UserRole.Admin, c.AtorId));

        using var response = await c.Client.SendAsync(request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        AssertNadaMudou(c);
    }

    // ---------- Equipe: remover ----------

    [Fact]
    public async Task Delete_equipe_retorna_204_audita_e_repetir_retorna_404()
    {
        var c = await CriarCenarioAsync();
        var rota = $"/equipe/{c.MembroId}";

        Assert.Equal(HttpStatusCode.NoContent, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));

        Assert.Empty(c.Equipe.Membros);
        var log = Assert.Single(c.Logs.Logs);
        Assert.Equal("equipe_removida", log.Acao);
        Assert.Equal(c.MembroId, log.EntidadeId);

        Assert.Equal(HttpStatusCode.NotFound, await EnviarAsync(c, Pedido(HttpMethod.Delete, rota, UserRole.Admin, c.AtorId)));
        Assert.Single(c.Logs.Logs);
    }

    [Fact]
    public async Task Delete_equipe_inexistente_retorna_404_e_nao_audita()
    {
        var c = await CriarCenarioAsync();

        var status = await EnviarAsync(c, Pedido(HttpMethod.Delete, $"/equipe/{Guid.NewGuid()}", UserRole.Master, c.AtorId));

        Assert.Equal(HttpStatusCode.NotFound, status);
        AssertNadaMudou(c);
    }
}
