namespace KhazObras.Application.Relatorios;

/// <summary>
/// Limita quantos PDFs consolidados sao gerados ao mesmo tempo na instancia (a geracao e pesada em CPU e memoria) e guarda o tempo
/// maximo de uma geracao. Registrado como SINGLETON: o semaforo vale para todas as requisicoes. A vaga so volta quando o trabalho
/// termina de verdade (mesmo que a requisicao ja tenha desistido por timeout), para o limite continuar honesto.
/// </summary>
public sealed class RelatorioConsolidadoLimitador
{
    private readonly SemaphoreSlim _semaforo;

    public RelatorioConsolidadoLimitador(int maxSimultaneas, TimeSpan espera, TimeSpan tempoMaximo)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(maxSimultaneas, 1);
        _semaforo = new SemaphoreSlim(maxSimultaneas, maxSimultaneas);
        Espera = espera;
        TempoMaximo = tempoMaximo;
    }

    /// <summary>Quanto esperar por uma vaga antes de desistir (429).</summary>
    public TimeSpan Espera { get; }

    /// <summary>Tempo total de uma geracao (504 se estourar).</summary>
    public TimeSpan TempoMaximo { get; }

    public static RelatorioConsolidadoLimitador Padrao() => new(
        RelatorioConsolidadoLimites.MaxGeracoesSimultaneas,
        RelatorioConsolidadoLimites.EsperaPorVaga,
        RelatorioConsolidadoLimites.TempoMaximo);

    /// <summary>Uma vaga, ou null se nenhuma abriu dentro de <see cref="Espera"/>. Quem recebe a vaga deve descarta-la (Dispose).</summary>
    public async Task<IDisposable?> EntrarAsync(CancellationToken cancellationToken)
    {
        return await _semaforo.WaitAsync(Espera, cancellationToken) ? new Vaga(_semaforo) : null;
    }

    private sealed class Vaga : IDisposable
    {
        private SemaphoreSlim? _semaforo;

        public Vaga(SemaphoreSlim semaforo) => _semaforo = semaforo;

        // Idempotente: soltar duas vezes nao abre uma vaga a mais.
        public void Dispose() => Interlocked.Exchange(ref _semaforo, null)?.Release();
    }
}
