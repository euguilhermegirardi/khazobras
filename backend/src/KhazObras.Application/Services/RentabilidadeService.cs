using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Rentabilidade;

namespace KhazObras.Application.Services;

/// <summary>
/// Rentabilidade da obra (so Admin/Master). Custo, medido, etapas e obra vem do <see cref="IDashboardAdminRepository"/> (a
/// mesma leitura do dashboard admin); faturado e recebido, do <see cref="IRentabilidadeRepository"/>. Toda formula vive em
/// <see cref="RentabilidadeCalculo"/>; aqui so montagem de DTO e arredondamento da borda. O endpoint ja resolveu a obra
/// (404) e validou o acesso (EnsureAccessAsync).
/// </summary>
public sealed class RentabilidadeService
{
    private readonly IDashboardAdminRepository _dashboardRepository;
    private readonly IRentabilidadeRepository _repository;
    private readonly TimeProvider _timeProvider;

    public RentabilidadeService(
        IDashboardAdminRepository dashboardRepository, IRentabilidadeRepository repository, TimeProvider timeProvider)
    {
        _dashboardRepository = dashboardRepository;
        _repository = repository;
        _timeProvider = timeProvider;
    }

    /// <summary>Null se a obra nao existir.</summary>
    public async Task<RentabilidadeResponse?> GetAsync(Guid obraId, CancellationToken cancellationToken = default)
    {
        var dados = await _dashboardRepository.GetObraAsync(obraId, cancellationToken);
        if (dados is null)
        {
            return null;
        }

        var receita = await _repository.GetReceitaAsync(obraId, cancellationToken);
        var hoje = RelogioSaoPaulo.Hoje(_timeProvider);

        // Sem nenhum pagamento registrado nao ha "recebido": null (e aviso), nao 0.
        decimal? recebido = receita.QuantidadePagamentos > 0 ? receita.ValorRecebido : null;

        var r = RentabilidadeCalculo.Calcular(
            dados.Obra,
            dados.Etapas,
            dados.CustoPorCategoria,
            dados.CustoPorMes,
            dados.MedidoPorMes,
            receita.ValorFaturado,
            recebido,
            hoje);

        return new RentabilidadeResponse(
            obraId,
            hoje,
            new RentabilidadeReceitaResponse(
                Arred2(r.ValorContratado),
                Arred2(r.ValorMedido),
                Arred2(r.ValorFaturado),
                Arred2(r.ValorRecebido),
                Arred2(r.SaldoAMedir)),
            new RentabilidadeCustoResponse(
                Arred2(r.CustoReal),
                r.CustoPorCategoria
                    .Select(c => new RentabilidadeCustoCategoriaResponse(
                        c.Categoria.ToString(), Arred2(c.Valor), Arred1(c.PercentualDoCusto), Arred1(c.PercentualDaReceita)))
                    .ToList()),
            new RentabilidadeMargemResponse(
                Arred2(r.MargemReais), Arred1(r.MargemPercentual), Arred2(r.MargemDeCaixaReais)),
            new RentabilidadeProjecaoResponse(
                IndicadoresObraCalculo.Arredondar(r.AvancoReal, 1),
                Arred2(r.CustoEstimadoNoTermino),
                Arred2(r.MargemProjetadaReais),
                Arred1(r.MargemProjetadaPercentual)),
            r.SerieMensal
                .Select(m => new RentabilidadeMesResponse(
                    m.Mes,
                    Arred2(m.ReceitaMedida),
                    Arred2(m.CustoReal),
                    Arred2(m.Margem),
                    Arred2(m.ReceitaMedidaAcumulada),
                    Arred2(m.CustoRealAcumulado),
                    Arred2(m.MargemAcumulada)))
                .ToList(),
            r.Truncado,
            RentabilidadeCalculo.LimiteMeses,
            r.Avisos,
            RentabilidadeCalculo.FormulasProvisorias,
            RentabilidadeCalculo.FormulasProvisorias ? RentabilidadeCalculo.RotuloFormulasProvisorias : null);
    }

    private static decimal Arred2(decimal valor) => IndicadoresObraCalculo.Arredondar(valor, 2);

    private static decimal? Arred2(decimal? valor) => IndicadoresObraCalculo.Arredondar(valor, 2);

    private static decimal? Arred1(decimal? valor) => IndicadoresObraCalculo.Arredondar(valor, 1);
}
