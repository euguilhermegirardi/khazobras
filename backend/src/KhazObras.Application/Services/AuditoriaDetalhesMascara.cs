using System.Text.Json;
using System.Text.Json.Nodes;

namespace KhazObras.Application.Services;

/// <summary>
/// Mascara de leitura do campo <c>detalhes</c> da auditoria. Aplicada em TODA consulta (listagem geral, rota por entidade e
/// o historico do relatorio mensal), mesmo que hoje nenhum <c>RegistrarAsync</c> grave dado sensivel: protege contra um
/// registro futuro ou antigo que grave. Regras:
/// <list type="bullet">
/// <item>Chave sensivel (qualquer nivel, objetos e arrays): o valor inteiro vira <c>"***"</c>. A chave e comparada sem caixa
/// e sem caracteres que nao sao letra nem digito (<c>_</c>, <c>-</c>, espaco, ponto), por CONTEM: <c>senha_atual</c>,
/// <c>passwordHash</c> e <c>E-Mail</c> sao sensiveis.</item>
/// <item>JSON ilegivel, profundo demais ou cuja raiz nao e objeto/array vira <c>null</c>; nunca devolve texto cru.</item>
/// <item>Valores monetarios (<c>valor</c>, <c>valorContratado</c>) continuam: auditoria financeira, so o Master le.</item>
/// </list>
/// </summary>
public static class AuditoriaDetalhesMascara
{
    public const string Oculto = "***";

    // Termos ja normalizados (minusculos, so letras e digitos). "e-mail" vira "email".
    private static readonly string[] TermosSensiveis =
    [
        "senha", "password", "passwd", "hash", "token", "secret", "chave",
        "apikey", "accesskey", "storagekey", "authorization",
        "cpf", "cnpj", "telefone", "phone", "celular", "email"
    ];

    public static bool ChaveSensivel(string? chave)
    {
        if (string.IsNullOrEmpty(chave))
        {
            return false;
        }

        var normalizada = new string(chave.Where(char.IsLetterOrDigit).Select(char.ToLowerInvariant).ToArray());
        return TermosSensiveis.Any(t => normalizada.Contains(t, StringComparison.Ordinal));
    }

    /// <summary>Devolve o JSON mascarado como no (objeto ou array), ou null se vazio, ilegivel ou de raiz escalar.</summary>
    public static JsonNode? Mascarar(string? detalhes)
    {
        if (string.IsNullOrWhiteSpace(detalhes))
        {
            return null;
        }

        JsonNode? raiz;
        try
        {
            raiz = JsonNode.Parse(detalhes);
        }
        catch (Exception e) when (e is JsonException or ArgumentException or InvalidOperationException)
        {
            return null;
        }

        if (raiz is not (JsonObject or JsonArray))
        {
            return null;
        }

        Aplicar(raiz);
        return raiz;
    }

    /// <summary>Mesma regra, devolvendo texto JSON (contrato antigo da rota por entidade). Null se vazio ou ilegivel.</summary>
    public static string? MascararTexto(string? detalhes) => Mascarar(detalhes)?.ToJsonString();

    private static void Aplicar(JsonNode? no)
    {
        switch (no)
        {
            case JsonObject objeto:
                foreach (var chave in objeto.Select(p => p.Key).ToList())
                {
                    if (ChaveSensivel(chave))
                    {
                        objeto[chave] = JsonValue.Create(Oculto);
                    }
                    else
                    {
                        Aplicar(objeto[chave]);
                    }
                }

                break;

            case JsonArray lista:
                foreach (var item in lista)
                {
                    Aplicar(item);
                }

                break;
        }
    }
}
