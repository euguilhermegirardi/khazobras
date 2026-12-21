using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Dashboard;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Application.Services;

/// <summary>
/// Dashboard ADMIN por obra e comparativo entre obras. Le custo real e margem: o endpoint so pode ser chamado por
/// Admin/Master (AdminOrMaster). Toda formula vive em <see cref="IndicadoresObraCalculo"/> (provisorias); aqui so
/// montagem de DTO e arredondamento da borda.
/// </summary>
public sealed class DashboardAdminService
{
    /// <summary>Maximo de obras no comparativo; acima disso devolve estas e <c>truncado: true</c>.</summary>
    public const int LimiteComparativo = 200;

    /// <summary>Tamanho maximo do texto da busca (depois do trim).</summary>
    public const int BuscaMaxima = 150;

    private readonly IDashboardAdminRepository _repository;
    private readonly TimeProvider _timeProvider;

    public DashboardAdminService(IDashboardAdminRepository repository, TimeProvider timeProvider)
    {
        _repository = repository;
        _timeProvider = timeProvider;
    }

    /// <summary>Null se a obra nao existir. O endpoint ja validou o acesso a ela (EnsureAccessAsync).</summary>
    public async Task<DashboardAdminResponse?> GetObraAsync(Guid obraId, CancellationToken cancellationToken = default)
    {
        var dados = await _repository.GetObraAsync(obraId, cancellationToken);
        if (dados is null)
        {
            return null;
        }

        var obra = dados.Obra;
        var hoje = RelogioSaoPaulo.Hoje(_timeProvider);

        var etapas = dados.Etapas
            .OrderBy(e => e.Ordem)
            .ThenBy(e => e.DataInicioPrevista ?? DateOnly.MaxValue)
            .ToList();

        var custoReal = dados.CustoPorMes.Sum(m => m.Valor);
        var valorMedido = dados.MedidoPorMes.Sum(m => m.Valor);
        var ind = IndicadoresObraCalculo.Calcular(obra, etapas, custoReal, valorMedido, hoje);

        var porCategoria = Enum.GetValues<ItemTipo>()
            .Select(tipo => new DashboardCustoCategoriaResponse(
                tipo.ToString(),
                Arred2(dados.CustoPorCategoria.Where(c => c.Categoria == tipo).Sum(c => c.Valor))))
            .ToList();

        var serie = IndicadoresObraCalculo.SerieMensal(dados.CustoPorMes, dados.MedidoPorMes)
            .Select(p => new DashboardSerieMensalResponse(
                p.Competencia, Arred2(p.Custo), Arred2(p.Medido), Arred2(p.CustoAcumulado), Arred2(p.MedidoAcumulado)))
            .ToList();

        var etapasResponse = etapas
            .Select(e => new DashboardAdminEtapaResponse(
                e.Id,
                e.Nome,
                e.Ordem,
                e.PercentualPeso,
                e.Status,
                e.PercentualConcluido,
                IndicadoresObraCalculo.Arredondar(IndicadoresObraCalculo.PercentualPlanejadoEtapa(e, hoje), 1),
                e.DataInicioPrevista,
                e.DataFimPrevista,
                e.DataInicioReal,
                e.DataFimReal,
                IndicadoresObraCalculo.EtapaAtrasada(e, hoje)))
            .ToList();

        var avisos = new List<string>();
        if (ind.EtapasSemDatas > 0)
        {
            avisos.Add(
                $"{ind.EtapasSemDatas} etapa(s) sem data prevista de início ou de fim ficaram fora do avanço planejado.");
        }

        return new DashboardAdminResponse(
            new DashboardObraResponse(obra.Id, obra.Nome, obra.DataInicio, obra.DataPrevisaoTermino, obra.Status.ToString(), obra.ClienteNome),
            new DashboardAdminValoresResponse(
                Arred2(obra.ValorContratado),
                Arred2(ind.ValorMedido),
                Arred2(ind.ValorAMedir),
                Arred2(ind.CustoReal),
                Arred2(ind.ValorAgregado),
                Arred2(ind.MargemReais),
                IndicadoresObraCalculo.Arredondar(ind.MargemPercentual, 1)),
            new DashboardAdminIndicadoresResponse(
                IndicadoresObraCalculo.Arredondar(ind.AvancoReal, 1),
                IndicadoresObraCalculo.Arredondar(ind.AvancoPlanejado, 1),
                IndicadoresObraCalculo.Arredondar(ind.Spi, 2),
                IndicadoresObraCalculo.Arredondar(ind.Cpi, 2),
                ind.EtapasSemDatas),
            new DashboardAdminPrazoResponse(
                obra.DataInicio, obra.DataPrevisaoTermino, ind.DiasRestantes, ind.AtrasoDias, ind.DesvioProjetadoDias),
            porCategoria,
            serie,
            etapasResponse,
            IndicadoresObraCalculo.FormulasProvisorias,
            Rotulo(),
            avisos,
            _timeProvider.GetUtcNow());
    }

    /// <summary>Comparativo das obras visiveis a Admin/Master (hoje, todas), com o teto de <see cref="LimiteComparativo"/>.</summary>
    public async Task<ComparativoResponse> GetComparativoAsync(
        ObraStatus? status, string? busca, CancellationToken cancellationToken = default)
    {
        var buscaLimpa = string.IsNullOrWhiteSpace(busca) ? null : busca.Trim();
        var dados = await _repository.GetComparativoAsync(status, buscaLimpa, LimiteComparativo, cancellationToken);
        var hoje = RelogioSaoPaulo.Hoje(_timeProvider);

        var itens = dados.Obras
            .Take(LimiteComparativo)
            .Select(o =>
            {
                var ind = IndicadoresObraCalculo.Calcular(o.Obra, o.Etapas, o.CustoReal, o.ValorMedido, hoje);
                return new ComparativoObraResponse(
                    o.Obra.Id,
                    o.Obra.Nome,
                    o.Obra.Status.ToString(),
                    Arred2(o.Obra.ValorContratado),
                    Arred2(ind.ValorMedido),
                    Arred2(ind.CustoReal),
                    IndicadoresObraCalculo.Arredondar(ind.MargemPercentual, 1),
                    IndicadoresObraCalculo.Arredondar(ind.AvancoReal, 1),
                    IndicadoresObraCalculo.Arredondar(ind.AvancoPlanejado, 1),
                    IndicadoresObraCalculo.Arredondar(ind.Spi, 2),
                    IndicadoresObraCalculo.Arredondar(ind.Cpi, 2),
                    ind.DiasRestantes);
            })
            .ToList();

        return new ComparativoResponse(
            itens,
            dados.Truncado || dados.Obras.Count > LimiteComparativo,
            LimiteComparativo,
            IndicadoresObraCalculo.FormulasProvisorias,
            Rotulo(),
            _timeProvider.GetUtcNow());
    }

    /// <summary>Filtro de status do comparativo: snake_case como no request (em_andamento, concluida, pausada).</summary>
    public static bool TryParseStatus(string? valor, out ObraStatus status)
    {
        switch (valor?.Trim().ToLowerInvariant())
        {
            case "em_andamento":
                status = ObraStatus.EmAndamento;
                return true;
            case "concluida":
                status = ObraStatus.Concluida;
                return true;
            case "pausada":
                status = ObraStatus.Pausada;
                return true;
            default:
                status = default;
                return false;
        }
    }

    private static string? Rotulo() =>
        IndicadoresObraCalculo.FormulasProvisorias ? IndicadoresObraCalculo.RotuloFormulasProvisorias : null;

    private static decimal Arred2(decimal valor) => IndicadoresObraCalculo.Arredondar(valor, 2);
}
