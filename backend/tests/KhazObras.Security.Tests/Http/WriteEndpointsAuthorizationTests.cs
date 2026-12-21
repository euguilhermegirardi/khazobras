using System.Net;
using System.Net.Http.Headers;
using System.Text;
using KhazObras.Domain.Enums;
using Xunit;

namespace KhazObras.Security.Tests.Http;

/// <summary>
/// Regra 6 do CLAUDE.md: cliente e somente leitura (unica escrita: aprovar medicao).
/// Regra 5: modulos internos = AdminOrMaster; usuarios e auditoria = MasterOnly.
/// Estes testes passam pelo pipeline HTTP real (ao contrario dos testes com fakes).
/// </summary>
public sealed class WriteEndpointsAuthorizationTests : IClassFixture<ApiFactory>
{
    private const string Id = "11111111-1111-1111-1111-111111111111";
    private readonly HttpClient _client;

    public WriteEndpointsAuthorizationTests(ApiFactory factory) => _client = factory.CreateApiClient();

    private async Task<HttpStatusCode> SendAsync(string method, string route, UserRole? role)
    {
        var request = new HttpRequestMessage(new HttpMethod(method), route);
        if (method != "GET")
        {
            request.Content = IsUpload(route)
                ? MultipartBody()
                : new StringContent("{}", Encoding.UTF8, "application/json");
        }

        if (role is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value));
        }

        using var response = await _client.SendAsync(request);
        return response.StatusCode;
    }

    // Rotas com IFormFile so casam no roteamento com multipart (senao 415 antes da autorizacao).
    private static bool IsUpload(string route) =>
        route.EndsWith("/anexos") || route.EndsWith("/fotos") || route.EndsWith("/projetos");

    private static MultipartFormDataContent MultipartBody()
    {
        var content = new MultipartFormDataContent();
        content.Add(new ByteArrayContent([1, 2, 3]), "file", "teste.pdf");
        return content;
    }

    /// <summary>Rotas que exigem Admin ou Master (escrita de obra + modulos internos).</summary>
    public static TheoryData<string, string> RotasAdminOuMaster => new()
    {
        { "POST", "/obras" },
        { "PUT", $"/obras/{Id}" },
        { "POST", "/etapas" },
        { "POST", "/medicoes" },
        { "POST", $"/medicoes/{Id}/issue-invoice" },
        { "GET", $"/obras/{Id}/medicoes/resumo" },
        { "POST", "/contratos" },
        { "POST", $"/contratos/{Id}/pagamentos" },
        { "POST", "/financeiro/lancamentos" },
        { "POST", $"/financeiro/lancamentos/{Id}/anexos" },
        { "PATCH", $"/financeiro/lancamentos/{Id}/visibilidade" },
        { "GET", "/financeiro/categorias" },
        { "GET", $"/obras/{Id}/financeiro/resumo" },
        { "PUT", $"/financeiro/lancamentos/{Id}" },
        { "DELETE", $"/financeiro/lancamentos/{Id}" },
        { "PATCH", $"/obras/{Id}/financeiro/lancamentos/visibilidade" },
        { "DELETE", $"/financeiro/anexos/{Id}" },
        { "POST", "/relatorios-fotograficos" },
        { "POST", $"/relatorios-fotograficos/{Id}/fotos" },
        { "PUT", $"/relatorios-fotograficos/{Id}" },
        { "DELETE", $"/relatorios-fotograficos/{Id}" },
        { "PATCH", $"/relatorios-fotograficos/{Id}/fotos/ordem" },
        { "PATCH", $"/fotos/{Id}" },
        { "DELETE", $"/fotos/{Id}" },
        { "POST", "/relatorios-mensais" },
        { "PUT", $"/relatorios-mensais/{Id}" },
        { "DELETE", $"/relatorios-mensais/{Id}" },
        { "POST", $"/relatorios-mensais/{Id}/publish" },
        { "GET", $"/relatorios-mensais/{Id}/historico" },
        { "POST", $"/obras/{Id}/projetos" },
        { "PUT", $"/projetos/{Id}" },
        { "DELETE", $"/projetos/{Id}" },
        { "POST", "/notificacoes" },
        { "POST", $"/obras/{Id}/notificacoes" },
        { "GET", $"/obras/{Id}/notificacoes/destinatarios" },
        { "POST", "/fornecedores" },
        { "GET", "/fornecedores" },
        { "GET", $"/fornecedores/{Id}" },
        { "PUT", $"/fornecedores/{Id}" },
        { "DELETE", $"/fornecedores/{Id}" },
        { "GET", $"/obras/{Id}/prestadores" },
        { "GET", $"/obras/{Id}/prestadores/{Id}" },
        { "POST", $"/obras/{Id}/prestadores" },
        { "PUT", $"/obras/{Id}/prestadores/{Id}" },
        { "DELETE", $"/obras/{Id}/prestadores/{Id}" },
        { "GET", $"/obras/{Id}/estoque/itens" },
        { "GET", $"/obras/{Id}/estoque/itens/{Id}" },
        { "POST", $"/obras/{Id}/estoque/itens" },
        { "PUT", $"/obras/{Id}/estoque/itens/{Id}" },
        { "DELETE", $"/obras/{Id}/estoque/itens/{Id}" },
        { "GET", $"/obras/{Id}/estoque/itens/{Id}/movimentacoes" },
        { "POST", $"/obras/{Id}/estoque/itens/{Id}/movimentacoes" },
        { "GET", $"/obras/{Id}/curva-s" },
        { "GET", $"/obras/{Id}/rentabilidade" },
        { "GET", $"/obras/{Id}/kpis" },
        { "GET", $"/obras/{Id}/proximas-acoes" },
        { "GET", $"/obras/{Id}/proximas-acoes/{Id}" },
        { "POST", $"/obras/{Id}/proximas-acoes" },
        { "PUT", $"/obras/{Id}/proximas-acoes/{Id}" },
        { "DELETE", $"/obras/{Id}/proximas-acoes/{Id}" },
        { "GET", $"/obras/{Id}/rdo" },
        { "GET", $"/obras/{Id}/rdo/{Id}" },
        { "POST", $"/obras/{Id}/rdo" },
        { "PUT", $"/obras/{Id}/rdo/{Id}" },
        { "DELETE", $"/obras/{Id}/rdo/{Id}" },
        { "GET", $"/obras/{Id}/relatorio-consolidado" },
        { "POST", "/pipeline" },
        { "GET", "/pipeline" },
        { "GET", $"/pipeline/{Id}" },
        { "PUT", $"/pipeline/{Id}" },
        { "DELETE", $"/pipeline/{Id}" },
        { "GET", "/empresa" },
        { "PUT", "/empresa" },
        { "GET", "/equipe" },
        { "POST", "/equipe" },
        { "PUT", $"/equipe/{Id}" },
        { "DELETE", $"/equipe/{Id}" },
    };

    /// <summary>Rotas exclusivas do Master.</summary>
    public static TheoryData<string, string> RotasSomenteMaster => new()
    {
        { "POST", "/users" },
        { "GET", "/users" },
        { "POST", $"/users/{Id}/obras/{Id}" },
        { "DELETE", $"/users/{Id}/obras/{Id}" },
        { "GET", $"/users/{Id}" },
        { "PATCH", $"/users/{Id}/ativo" },
        { "GET", $"/auditoria/obra/{Id}" },
        { "GET", "/auditoria" },
        { "GET", "/auditoria?pageIndex=0&pageSize=20&acao=obra_criada&busca=a" },
        { "GET", "/auditoria/opcoes" },
    };

    /// <summary>Rotas de escrita cujo handler valida o corpo antes de tocar no banco (400 sem DB).</summary>
    public static TheoryData<string, string> RotasDeEscritaComValidacaoPrimeiro => new()
    {
        { "POST", "/obras" },
        { "POST", "/etapas" },
        { "POST", "/medicoes" },
        { "POST", "/contratos" },
        { "POST", "/financeiro/lancamentos" },
        { "POST", "/relatorios-fotograficos" },
        { "POST", "/relatorios-mensais" },
        { "PUT", "/empresa" },
        { "POST", "/equipe" },
        { "POST", "/fornecedores" },
        { "POST", "/pipeline" },
    };

    [Theory]
    [MemberData(nameof(RotasAdminOuMaster))]
    public async Task Cliente_nao_acessa_rotas_de_admin(string method, string route)
    {
        Assert.Equal(HttpStatusCode.Forbidden, await SendAsync(method, route, UserRole.Client));
    }

    [Theory]
    [MemberData(nameof(RotasSomenteMaster))]
    public async Task Cliente_nao_acessa_rotas_do_master(string method, string route)
    {
        Assert.Equal(HttpStatusCode.Forbidden, await SendAsync(method, route, UserRole.Client));
    }

    [Theory]
    [MemberData(nameof(RotasSomenteMaster))]
    public async Task Admin_nao_acessa_rotas_do_master(string method, string route)
    {
        Assert.Equal(HttpStatusCode.Forbidden, await SendAsync(method, route, UserRole.Admin));
    }

    [Theory]
    [InlineData("GET", "/obras")]
    [InlineData("POST", "/obras")]
    [InlineData("PUT", "/obras/11111111-1111-1111-1111-111111111111")]
    [InlineData("POST", "/etapas")]
    [InlineData("GET", "/users")]
    [InlineData("GET", "/pipeline")]
    [InlineData("POST", "/pipeline")]
    [InlineData("GET", "/pipeline/11111111-1111-1111-1111-111111111111")]
    [InlineData("PUT", "/pipeline/11111111-1111-1111-1111-111111111111")]
    [InlineData("DELETE", "/pipeline/11111111-1111-1111-1111-111111111111")]
    [InlineData("GET", "/empresa")]
    [InlineData("PUT", "/empresa")]
    [InlineData("GET", "/equipe")]
    [InlineData("POST", "/equipe")]
    [InlineData("GET", "/fornecedores")]
    [InlineData("POST", "/fornecedores")]
    [InlineData("PUT", "/fornecedores/11111111-1111-1111-1111-111111111111")]
    [InlineData("DELETE", "/fornecedores/11111111-1111-1111-1111-111111111111")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/prestadores")]
    [InlineData("POST", "/obras/11111111-1111-1111-1111-111111111111/prestadores")]
    [InlineData("PUT", "/obras/11111111-1111-1111-1111-111111111111/prestadores/11111111-1111-1111-1111-111111111111")]
    [InlineData("DELETE", "/obras/11111111-1111-1111-1111-111111111111/prestadores/11111111-1111-1111-1111-111111111111")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/estoque/itens")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/estoque/itens/11111111-1111-1111-1111-111111111111")]
    [InlineData("POST", "/obras/11111111-1111-1111-1111-111111111111/estoque/itens")]
    [InlineData("PUT", "/obras/11111111-1111-1111-1111-111111111111/estoque/itens/11111111-1111-1111-1111-111111111111")]
    [InlineData("DELETE", "/obras/11111111-1111-1111-1111-111111111111/estoque/itens/11111111-1111-1111-1111-111111111111")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/estoque/itens/11111111-1111-1111-1111-111111111111/movimentacoes")]
    [InlineData("POST", "/obras/11111111-1111-1111-1111-111111111111/estoque/itens/11111111-1111-1111-1111-111111111111/movimentacoes")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/curva-s")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/rentabilidade")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/kpis")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/proximas-acoes")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/proximas-acoes/11111111-1111-1111-1111-111111111111")]
    [InlineData("POST", "/obras/11111111-1111-1111-1111-111111111111/proximas-acoes")]
    [InlineData("PUT", "/obras/11111111-1111-1111-1111-111111111111/proximas-acoes/11111111-1111-1111-1111-111111111111")]
    [InlineData("DELETE", "/obras/11111111-1111-1111-1111-111111111111/proximas-acoes/11111111-1111-1111-1111-111111111111")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/rdo")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/rdo/11111111-1111-1111-1111-111111111111")]
    [InlineData("POST", "/obras/11111111-1111-1111-1111-111111111111/rdo")]
    [InlineData("PUT", "/obras/11111111-1111-1111-1111-111111111111/rdo/11111111-1111-1111-1111-111111111111")]
    [InlineData("DELETE", "/obras/11111111-1111-1111-1111-111111111111/rdo/11111111-1111-1111-1111-111111111111")]
    [InlineData("GET", "/obras/11111111-1111-1111-1111-111111111111/relatorio-consolidado")]
    [InlineData("POST", "/users/me/senha")]
    [InlineData("GET", "/auditoria")]
    [InlineData("GET", "/auditoria/opcoes")]
    [InlineData("GET", "/auditoria/obra/11111111-1111-1111-1111-111111111111")]
    public async Task Sem_token_retorna_401(string method, string route)
    {
        Assert.Equal(HttpStatusCode.Unauthorized, await SendAsync(method, route, role: null));
    }

    /// <summary>
    /// POST /users/me/senha exige apenas autenticacao (qualquer perfil): com token, passa da autorizacao e o corpo
    /// vazio e rejeitado pela validacao (400, antes de tocar no banco). Controle positivo: nao e 401 nem 403.
    /// </summary>
    [Theory]
    [InlineData(UserRole.Client)]
    [InlineData(UserRole.Admin)]
    [InlineData(UserRole.Master)]
    public async Task Troca_da_propria_senha_exige_so_autenticacao(UserRole role)
    {
        Assert.Equal(HttpStatusCode.BadRequest, await SendAsync("POST", "/users/me/senha", role));
    }

    [Fact]
    public async Task Token_com_assinatura_invalida_retorna_401()
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/obras");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(UserRole.Master) + "x");

        using var response = await _client.SendAsync(request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    /// <summary>
    /// Controle positivo: garante que o teste nao passa "por acidente" (ex.: tudo devolvendo 403).
    /// Admin e Master passam da autorizacao nessas rotas; o corpo vazio {} e rejeitado pela validacao (400).
    /// </summary>
    [Theory]
    [MemberData(nameof(RotasDeEscritaComValidacaoPrimeiro))]
    public async Task Admin_e_master_passam_da_autorizacao_nas_rotas_de_escrita(string method, string route)
    {
        foreach (var role in new[] { UserRole.Admin, UserRole.Master })
        {
            var status = await SendAsync(method, route, role);

            Assert.Equal(HttpStatusCode.BadRequest, status);
        }
    }
}
