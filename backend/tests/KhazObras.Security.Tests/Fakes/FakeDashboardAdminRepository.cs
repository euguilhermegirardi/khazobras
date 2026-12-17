using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Dashboard admin e comparativo em memoria. Espelha o SQL real: tudo preso a obra; custo real = TODOS os lancamentos da obra;
/// medido = medicoes approved/invoice_issued; meses pelo primeiro dia da competencia; comparativo filtrado por status e
/// busca (texto literal, sem diferenciar maiusculas), ordenado por nome, com LIMIT limite+1 e <c>Truncado</c>.
/// Guarda os parametros recebidos para os testes provarem que os filtros chegam ao repositorio (SQL), e nao ao service.
/// </summary>
public sealed class FakeDashboardAdminRepository : IDashboardAdminRepository
{
    private readonly FakeObraRepository _obras;
    private readonly FakeEtapaRepository _etapas;
    private readonly FakeMedicaoRepository _medicoes;
    private readonly FakeFinanceiroRepository _financeiro;

    public FakeDashboardAdminRepository(
        FakeObraRepository obras, FakeEtapaRepository etapas, FakeMedicaoRepository medicoes, FakeFinanceiroRepository financeiro)
    {
        _obras = obras;
        _etapas = etapas;
        _medicoes = medicoes;
        _financeiro = financeiro;
    }

    public int ChamadasObra { get; private set; }
    public int ChamadasComparativo { get; private set; }
    public ObraStatus? UltimoStatus { get; private set; }
    public string? UltimaBusca { get; private set; }
    public int UltimoLimite { get; private set; }

    public async Task<DashboardAdminDados?> GetObraAsync(Guid obraId, CancellationToken cancellationToken = default)
    {
        ChamadasObra++;

        var obra = await _obras.GetByIdAsync(obraId);
        if (obra is null)
        {
            return null;
        }

        var etapas = await _etapas.GetByObraIdAsync(obraId);
        var (lancamentos, _) = await _financeiro.GetPagedByObraIdAsync(obraId, 0, int.MaxValue);
        var medicoes = await _medicoes.GetByObraIdAsync(obraId);

        var porCategoria = lancamentos
            .GroupBy(l => l.Categoria)
            .Select(g => new CustoCategoria { Categoria = g.Key, Valor = g.Sum(l => l.Valor) })
            .ToList();
        var custoPorMes = lancamentos
            .GroupBy(l => new DateOnly(l.MesCompetencia.Year, l.MesCompetencia.Month, 1))
            .OrderBy(g => g.Key)
            .Select(g => new CustoMes { Competencia = g.Key, Valor = g.Sum(l => l.Valor) })
            .ToList();

        return new DashboardAdminDados
        {
            Obra = obra,
            Etapas = etapas,
            CustoPorCategoria = porCategoria,
            CustoPorMes = custoPorMes,
            MedidoPorMes = MedidoPorMes(medicoes)
        };
    }

    public async Task<ComparativoDados> GetComparativoAsync(
        ObraStatus? status, string? busca, int limite, CancellationToken cancellationToken = default)
    {
        ChamadasComparativo++;
        UltimoStatus = status;
        UltimaBusca = busca;
        UltimoLimite = limite;

        var (todas, _) = await _obras.GetPagedAsync(0, int.MaxValue);

        var linhas = todas
            .Where(o => status is null || o.Status == status)
            .Where(o => string.IsNullOrEmpty(busca) || o.Nome.Contains(busca, StringComparison.OrdinalIgnoreCase))
            .OrderBy(o => o.Nome, StringComparer.OrdinalIgnoreCase)
            .ThenBy(o => o.Id)
            .Take(limite + 1)
            .ToList();

        var dados = new List<ComparativoObraDados>();
        foreach (var obra in linhas.Take(limite))
        {
            var etapas = await _etapas.GetByObraIdAsync(obra.Id);
            var (lancamentos, _) = await _financeiro.GetPagedByObraIdAsync(obra.Id, 0, int.MaxValue);
            var medicoes = await _medicoes.GetByObraIdAsync(obra.Id);

            dados.Add(new ComparativoObraDados
            {
                Obra = obra,
                Etapas = etapas,
                CustoReal = lancamentos.Sum(l => l.Valor),
                ValorMedido = MedidoPorMes(medicoes).Sum(m => m.Valor)
            });
        }

        return new ComparativoDados { Obras = dados, Truncado = linhas.Count > limite };
    }

    private static List<MedidoMes> MedidoPorMes(IReadOnlyList<Medicao> medicoes) =>
        medicoes
            .Where(m => m.Status is MedicaoStatus.Approved or MedicaoStatus.InvoiceIssued)
            .GroupBy(m => new DateOnly(m.Competencia.Year, m.Competencia.Month, 1))
            .OrderBy(g => g.Key)
            .Select(g => new MedidoMes { Competencia = g.Key, Valor = g.Sum(m => m.ValorTotal) })
            .ToList();
}
