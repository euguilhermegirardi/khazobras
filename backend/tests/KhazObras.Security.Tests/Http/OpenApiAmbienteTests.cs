using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace KhazObras.Security.Tests.Http;

/// <summary>
/// O documento OpenAPI lista todas as rotas e nao pode ficar publico em producao: so em Development.
/// A ApiFactory sobe em Development (padrao do WebApplicationFactory); aqui o ambiente e trocado por teste.
/// </summary>
public sealed class OpenApiAmbienteTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public OpenApiAmbienteTests(ApiFactory factory) => _factory = factory;

    private HttpClient CriarClient(string ambiente) =>
        _factory.WithWebHostBuilder(builder => builder.UseEnvironment(ambiente))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

    [Fact]
    public async Task Producao_anonimo_recebe_404_no_documento_openapi()
    {
        using var client = CriarClient("Production");

        using var response = await client.GetAsync("/openapi/v1.json");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Desenvolvimento_continua_servindo_o_documento_openapi()
    {
        using var client = CriarClient("Development");

        using var response = await client.GetAsync("/openapi/v1.json");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
