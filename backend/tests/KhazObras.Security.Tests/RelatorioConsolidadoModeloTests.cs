using System.Reflection;
using System.Text.RegularExpressions;
using KhazObras.Application.Relatorios;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>
/// Garantias estruturais do modelo do PDF consolidado (regra do dono: o PDF pode ser entregue ao cliente, entao NUNCA tem custo real
/// nem margem). O teste percorre o grafo de tipos alcancavel a partir de <see cref="RelatorioConsolidadoModelo"/>: se alguem
/// acrescentar um campo que puxe um DTO de Rentabilidade/KPIs/Financeiro, uma entidade de custo ou qualquer tipo de fora do namespace
/// do modelo, estes testes falham.
/// </summary>
public sealed class RelatorioConsolidadoModeloTests
{
    private const string NamespaceDoModelo = "KhazObras.Application.Relatorios";

    private static readonly Regex NomeProibido = new(
        "custo|margem|rentab|kpi|lancamento|financeiro|prestador|fornecedor|estoque|pipeline|valordiaria|curvas",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static HashSet<Type> GrafoDeTipos()
    {
        var vistos = new HashSet<Type>();
        Visitar(typeof(RelatorioConsolidadoModelo), vistos);
        return vistos;
    }

    private static void Visitar(Type tipo, HashSet<Type> vistos)
    {
        if (tipo.IsArray)
        {
            Visitar(tipo.GetElementType()!, vistos);
            return;
        }

        if (tipo.IsGenericType)
        {
            foreach (var argumento in tipo.GetGenericArguments())
            {
                Visitar(argumento, vistos);
            }
        }

        if (!vistos.Add(tipo))
        {
            return;
        }

        // Tipos da plataforma (string, decimal, DateOnly, IReadOnlyList<>, Nullable<>) nao tem o que percorrer.
        if (tipo.Namespace is null || !tipo.Namespace.StartsWith("KhazObras", StringComparison.Ordinal))
        {
            return;
        }

        foreach (var propriedade in tipo.GetProperties(BindingFlags.Public | BindingFlags.Instance))
        {
            Visitar(propriedade.PropertyType, vistos);
        }
    }

    [Fact]
    public void Todo_tipo_do_projeto_alcancavel_pelo_modelo_mora_no_namespace_do_modelo()
    {
        var doProjeto = GrafoDeTipos()
            .Where(t => t.Namespace?.StartsWith("KhazObras", StringComparison.Ordinal) == true)
            .ToList();

        Assert.Contains(typeof(RelatorioConsolidadoModelo), doProjeto);
        Assert.Contains(typeof(MedicaoConsolidada), doProjeto);
        Assert.Contains(typeof(RdoDiaConsolidado), doProjeto);
        Assert.Contains(typeof(FotoConsolidada), doProjeto);
        Assert.All(doProjeto, t => Assert.Equal(NamespaceDoModelo, t.Namespace));
    }

    [Fact]
    public void Modelo_nao_alcanca_tipos_de_custo_margem_rentabilidade_kpis_nem_lancamentos()
    {
        var grafo = GrafoDeTipos();

        Type[] proibidos =
        [
            typeof(KhazObras.Application.Dtos.Rentabilidade.RentabilidadeResponse),
            typeof(KhazObras.Application.Dtos.Rentabilidade.RentabilidadeCustoResponse),
            typeof(KhazObras.Application.Dtos.Kpis.KpisResponse),
            typeof(KhazObras.Application.Dtos.Kpis.KpisCustoResponse),
            typeof(KhazObras.Application.Dtos.CurvaS.CurvaSResponse),
            typeof(KhazObras.Application.Dtos.Financeiro.FinanceiroLancamentoResponse),
            typeof(KhazObras.Application.Dtos.Financeiro.FinanceiroResumoResponse),
            typeof(KhazObras.Application.Dtos.Dashboard.DashboardAdminResponse),
            typeof(KhazObras.Application.Dtos.Dashboard.DashboardCustoCategoriaResponse),
            typeof(KhazObras.Domain.Entities.FinanceiroLancamento),
            typeof(KhazObras.Domain.Entities.FinanceiroResumo),
            typeof(KhazObras.Domain.Entities.RentabilidadeReceitaDados),
            typeof(KhazObras.Domain.Entities.Prestador),
            typeof(KhazObras.Domain.Entities.EstoqueItem),
            typeof(KhazObras.Domain.Entities.Fornecedor)
        ];

        foreach (var tipo in proibidos)
        {
            Assert.DoesNotContain(tipo, grafo);
        }
    }

    [Fact]
    public void Nenhum_tipo_nem_propriedade_do_modelo_tem_nome_de_custo_ou_margem()
    {
        var nomes = GrafoDeTipos()
            .Where(t => t.Namespace == NamespaceDoModelo)
            .SelectMany(t => new[] { t.Name }.Concat(t.GetProperties(BindingFlags.Public | BindingFlags.Instance).Select(p => p.Name)))
            .ToList();

        Assert.NotEmpty(nomes);
        Assert.DoesNotContain(nomes, nome => NomeProibido.IsMatch(nome));
    }

    [Fact]
    public void Dinheiro_do_modelo_e_sempre_decimal()
    {
        var tiposDoModelo = GrafoDeTipos().Where(t => t.Namespace == NamespaceDoModelo);
        var propriedades = tiposDoModelo.SelectMany(t => t.GetProperties(BindingFlags.Public | BindingFlags.Instance)).ToList();

        Assert.DoesNotContain(propriedades, p => p.PropertyType == typeof(double) || p.PropertyType == typeof(float));
        Assert.DoesNotContain(propriedades, p => p.PropertyType == typeof(double?) || p.PropertyType == typeof(float?));
    }

    [Fact]
    public void Modelo_e_imutavel()
    {
        var propriedades = GrafoDeTipos()
            .Where(t => t.Namespace == NamespaceDoModelo && t.IsClass)
            .SelectMany(t => t.GetProperties(BindingFlags.Public | BindingFlags.Instance))
            .ToList();

        Assert.NotEmpty(propriedades);
        Assert.All(propriedades, p =>
        {
            var setter = p.SetMethod;
            var somenteInit = setter is null
                || setter.ReturnParameter.GetRequiredCustomModifiers()
                    .Any(m => m.FullName == "System.Runtime.CompilerServices.IsExternalInit");
            Assert.True(somenteInit, $"{p.DeclaringType!.Name}.{p.Name} tem setter publico mutavel");
        });
    }

    [Fact]
    public void Record_do_RDO_do_modelo_nao_tem_ocorrencias_nem_observacoes()
    {
        var nomes = typeof(RdoDiaConsolidado).GetProperties().Select(p => p.Name).ToList();

        Assert.DoesNotContain(nomes, n => n.Contains("Ocorrencia", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(nomes, n => n.Contains("Observac", StringComparison.OrdinalIgnoreCase));

        // E em nenhum tipo alcancavel pelo modelo.
        var todos = GrafoDeTipos()
            .Where(t => t.Namespace == NamespaceDoModelo)
            .SelectMany(t => t.GetProperties(BindingFlags.Public | BindingFlags.Instance))
            .Select(p => p.Name)
            .ToList();
        Assert.DoesNotContain(todos, n => n.Contains("Ocorrencia", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(todos, n => n.Contains("Observac", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void Nenhuma_chave_de_armazenamento_nem_url_no_modelo_de_fotos()
    {
        var nomes = typeof(FotoConsolidada).GetProperties().Select(p => p.Name).ToList();

        Assert.DoesNotContain(nomes, n => n.Contains("Key", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(nomes, n => n.Contains("Url", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(nomes, n => n.Contains("Storage", StringComparison.OrdinalIgnoreCase));
    }
}
