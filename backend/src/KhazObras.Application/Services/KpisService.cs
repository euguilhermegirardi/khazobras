using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Kpis;

namespace KhazObras.Application.Services;

/// <summary>
/// KPIs da obra (so Admin/Master). Obra, etapas e custo por mes vem do <see cref="IDashboardAdminRepository"/> (a mesma leitura
/// do dashboard admin, toda presa a obra_id no SQL); toda formula vive em <see cref="KpisCalculo"/>; aqui so montagem de DTO e
/// arredondamento da borda (percentuais 1 casa, SPI/CPI 2 casas, dinheiro 2 casas, afastando de zero). O endpoint ja resolveu a
/// obra (404) e validou o acesso (EnsureAccessAsync).
/// </summary>
public sealed class KpisService
{
    private readonly IDashboardAdminRepository _dashboardRepository;
    private readonly TimeProvider _timeProvider;

    public KpisService(IDashboardAdminRepository dashboardRepository, TimeProvider timeProvider)
    {
        _dashboardRepository = dashboardRepository;
        _timeProvider = timeProvider;
    }

    /// <summary>Null se a obra nao existir.</summary>
    public async Task<KpisResponse?> GetAsync(Guid obraId, CancellationToken cancellationToken = default)
    {
        var dados = await _dashboardRepository.GetObraAsync(obraId, cancellationToken);
        if (dados is null)
        {
            return null;
        }

        var hoje = RelogioSaoPaulo.Hoje(_timeProvider);
        var r = KpisCalculo.Calcular(dados.Obra, dados.Etapas.ToList(), dados.CustoPorMes.ToList(), hoje);

        var planejado = Arred1(r.AvancoPlanejado);
        var real = Arred1(r.AvancoReal);

        return new KpisResponse(
            obraId,
            r.Hoje,
            new KpisPrazoResponse(
                planejado,
                real,
                Arred2(r.Spi),
                real - planejado,
                r.InicioPrevisto,
                r.FimPrevisto,
                r.FimProjetado,
                r.DesvioPrazoDias),
            new KpisCustoResponse(
                Arred2(r.ValorContratado),
                Arred2(r.ValorAgregado),
                Arred2(r.CustoReal),
                Arred2(r.Cpi),
                Arred2(r.DesvioCusto)),
            r.Pontos
                .Select(p => new KpisMesResponse(
                    p.Mes,
                    Arred1(p.Planejado),
                    Arred1(p.Real),
                    Arred2(p.Spi),
                    Arred2(p.CustoRealAcumulado),
                    Arred2(p.ValorAgregado),
                    Arred2(p.Cpi)))
                .ToList(),
            r.Truncado,
            KpisCalculo.LimitePontos,
            r.Avisos,
            KpisCalculo.FormulasProvisorias,
            KpisCalculo.FormulasProvisorias ? KpisCalculo.RotuloFormulasProvisorias : null);
    }

    private static decimal Arred1(decimal valor) => IndicadoresObraCalculo.Arredondar(valor, 1);

    private static decimal? Arred1(decimal? valor) => IndicadoresObraCalculo.Arredondar(valor, 1);

    private static decimal Arred2(decimal valor) => IndicadoresObraCalculo.Arredondar(valor, 2);

    private static decimal? Arred2(decimal? valor) => IndicadoresObraCalculo.Arredondar(valor, 2);
}
