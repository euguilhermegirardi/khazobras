namespace KhazObras.Domain.Notificacoes;

/// <summary>
/// Lista fechada dos modulos do cliente que o Admin pode marcar como atualizados (SPEC secao 6 item 14).
/// Fonte unica: validators e services usam so esta classe. As chaves sao as mesmas do front
/// (frontend/src/modules/notificacoes/constants.ts), em minusculas.
/// </summary>
public static class NotificacaoModulos
{
    /// <summary>Canal das notificacoes que aparecem no sino do cliente (unico canal enviado nesta versao).</summary>
    public const string CanalApp = "app";

    /// <summary>Tamanho da coluna notificacoes.canal (VARCHAR(30)).</summary>
    public const int TamanhoMaximoCanal = 30;

    /// <summary>Sinonimo legado ja gravado em notificacoes antigas: "medicoes" vira "fechamento" ao gravar.</summary>
    private const string Medicoes = "medicoes";

    private const string Fechamento = "fechamento";

    public static readonly IReadOnlyList<string> Validos =
    [
        "dashboard",
        "cronograma",
        Fechamento,
        "financeiro",
        "contratos",
        "relatorio-fotografico",
        "relatorio-mensal",
        "projetos"
    ];

    /// <summary>
    /// Normaliza (trim + minusculas, "medicoes" -> "fechamento") e valida a lista. Devolve false com a mensagem
    /// quando a lista e nula/vazia, tem modulo desconhecido ou tem repetido (depois de normalizar).
    /// </summary>
    public static bool TryNormalizar(IReadOnlyCollection<string>? entrada, out List<string> normalizados, out string? erro)
    {
        normalizados = [];
        erro = null;

        if (entrada is null || entrada.Count == 0)
        {
            erro = "Informe ao menos um modulo.";
            return false;
        }

        foreach (var item in entrada)
        {
            var chave = (item ?? string.Empty).Trim().ToLowerInvariant();
            if (chave == Medicoes)
            {
                chave = Fechamento;
            }

            if (!Validos.Contains(chave))
            {
                erro = "Ha modulos invalidos na lista.";
                return false;
            }

            if (normalizados.Contains(chave))
            {
                erro = "Ha modulos repetidos na lista.";
                return false;
            }

            normalizados.Add(chave);
        }

        return true;
    }
}
