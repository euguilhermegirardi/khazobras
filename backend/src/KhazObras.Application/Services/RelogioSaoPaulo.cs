namespace KhazObras.Application.Services;

/// <summary>"Hoje" do engenheiro e do cliente: data UTC menos 3h (America/Sao_Paulo, sem horario de verao desde 2019).</summary>
public static class RelogioSaoPaulo
{
    private static readonly TimeSpan Offset = TimeSpan.FromHours(-3);

    public static DateOnly Hoje(TimeProvider timeProvider) =>
        DateOnly.FromDateTime(timeProvider.GetUtcNow().UtcDateTime.Add(Offset));

    /// <summary>
    /// Data de Sao Paulo de um instante gravado no banco. Kind Utc ou Unspecified e tratado como UTC (e como os repositorios
    /// devolvem os timestamptz); Kind Local e convertido antes.
    /// </summary>
    public static DateOnly DataLocal(DateTime instante)
    {
        var utc = instante.Kind == DateTimeKind.Local ? instante.ToUniversalTime() : instante;
        return DateOnly.FromDateTime(utc.Add(Offset));
    }
}
