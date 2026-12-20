using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.CurvaS;

namespace KhazObras.Application.Services;

/// <summary>
/// Curva S da obra (so Admin/Master). Le apenas as etapas da obra (<see cref="IEtapaRepository.GetByObraIdAsync"/>, preso a
/// obra_id no SQL) e delega toda formula a <see cref="CurvaSCalculo"/>; aqui so montagem de DTO e arredondamento da borda.
/// O endpoint ja resolveu a obra (404) e validou o acesso (EnsureAccessAsync).
/// </summary>
public sealed class CurvaSService
{
    private readonly IEtapaRepository _etapaRepository;
    private readonly TimeProvider _timeProvider;

    public CurvaSService(IEtapaRepository etapaRepository, TimeProvider timeProvider)
    {
        _etapaRepository = etapaRepository;
        _timeProvider = timeProvider;
    }

    public async Task<CurvaSResponse> GetAsync(Guid obraId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var etapas = await _etapaRepository.GetByObraIdAsync(obraId);
        var hoje = RelogioSaoPaulo.Hoje(_timeProvider);
        var resultado = CurvaSCalculo.Calcular(etapas.ToList(), hoje);

        var planejado = Arred1(resultado.AvancoPlanejado);
        var real = Arred1(resultado.AvancoReal);
        decimal? desvio = planejado is { } p && real is { } r ? r - p : null;

        var pontos = resultado.Pontos
            .Select(x => new CurvaSPontoResponse(x.Data, Arred1(x.Planejado), Arred1(x.Real)))
            .ToList();

        return new CurvaSResponse(
            obraId,
            resultado.Hoje,
            planejado,
            real,
            desvio,
            resultado.EtapasSemDatas,
            resultado.Avisos,
            CurvaSCalculo.FormulasProvisorias,
            CurvaSCalculo.FormulasProvisorias ? CurvaSCalculo.RotuloFormulasProvisorias : null,
            resultado.Truncado,
            pontos);
    }

    private static decimal? Arred1(decimal? valor) => IndicadoresObraCalculo.Arredondar(valor, 1);
}
