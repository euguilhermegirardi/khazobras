using System.Data;
using System.Data.Common;
using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using KhazObras.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace KhazObras.Security.Tests.Http;

/// <summary>
/// GET /healthcheck e anonimo e passa a informar a versao da API (1.0.0). Nada alem de status, database e version
/// pode aparecer (sem ambiente, caminhos nem commit). O banco e substituido por uma conexao falsa que responde "1".
/// </summary>
public sealed class HealthcheckVersaoTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public HealthcheckVersaoTests(ApiFactory factory) => _factory = factory;

    private HttpClient CriarClient() =>
        _factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IDbConnectionFactory>();
            services.AddSingleton<IDbConnectionFactory, BancoFalsoOk>();
        })).CreateClient();

    [Fact]
    public async Task Anonimo_recebe_200_com_versao_no_formato_semantico_e_nada_alem()
    {
        using var client = CriarClient();

        using var response = await client.GetAsync("/healthcheck");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var propriedades = json.RootElement.EnumerateObject().Select(p => p.Name).OrderBy(n => n).ToArray();
        Assert.Equal(new[] { "database", "status", "version" }, propriedades);
        Assert.Equal("healthy", json.RootElement.GetProperty("status").GetString());
        Assert.Equal("connected", json.RootElement.GetProperty("database").GetString());
        var version = json.RootElement.GetProperty("version").GetString();
        Assert.Matches(new Regex(@"^\d+\.\d+\.\d+$"), version);
        Assert.Equal("1.0.0", version);
    }

    [Fact]
    public async Task Banco_indisponivel_continua_500_sem_versao()
    {
        // ApiFactory aponta para uma porta fechada: a conexao real falha.
        using var client = _factory.CreateApiClient();

        using var response = await client.GetAsync("/healthcheck");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.DoesNotContain("version", await response.Content.ReadAsStringAsync());
    }

    private sealed class BancoFalsoOk : IDbConnectionFactory
    {
        public IDbConnection CreateConnection() => new ConexaoFalsa();
    }

    private sealed class ConexaoFalsa : DbConnection
    {
        private string _connectionString = "";

        public override string ConnectionString { get => _connectionString; set => _connectionString = value; }
        public override string Database => "falso";
        public override string DataSource => "falso";
        public override string ServerVersion => "0";
        public override ConnectionState State => ConnectionState.Open;
        public override void ChangeDatabase(string databaseName) { }
        public override void Close() { }
        public override void Open() { }
        protected override DbTransaction BeginDbTransaction(System.Data.IsolationLevel isolationLevel) =>
            throw new NotSupportedException();
        protected override DbCommand CreateDbCommand() => new ComandoFalso { Conexao = this };
    }

    private sealed class ComandoFalso : DbCommand
    {
        public DbConnection? Conexao { get; set; }

        public override string CommandText { get; set; } = "";
        public override int CommandTimeout { get; set; }
        public override CommandType CommandType { get; set; }
        public override bool DesignTimeVisible { get; set; }
        public override UpdateRowSource UpdatedRowSource { get; set; }
        protected override DbConnection? DbConnection { get => Conexao; set => Conexao = value; }
        protected override DbParameterCollection DbParameterCollection => throw new NotSupportedException();
        protected override DbTransaction? DbTransaction { get; set; }
        public override void Cancel() { }
        public override int ExecuteNonQuery() => 1;
        public override object? ExecuteScalar() => 1;
        public override void Prepare() { }
        protected override DbParameter CreateDbParameter() => throw new NotSupportedException();
        protected override DbDataReader ExecuteDbDataReader(CommandBehavior behavior) =>
            throw new NotSupportedException();
    }
}
