namespace KhazObras.Application.Services;

/// <summary>"Hoje" do engenheiro e do cliente: data UTC menos 3h (America/Sao_Paulo, sem horario de verao desde 2019).</summary>
public static class RelogioSaoPaulo
{
    private static readonly TimeSpan Offset = TimeSpan.FromHours(-3);

    public static DateOnly Hoje(TimeProvider timeProvider) =>
        DateOnly.FromDateTime(timeProvider.GetUtcNow().UtcDateTime.Add(Offset));
}
