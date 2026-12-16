namespace KhazObras.Domain.Pipelines;

/// <summary>
/// Etapas fixas do funil do Pipeline (SPEC secao 6 item 18). Fonte unica: validator, service, repositorio e
/// resposta usam so esta classe. A coluna <c>pipeline.etapa_funil</c> (VARCHAR(50)) guarda o CODIGO em minusculas
/// (<c>lead</c>, <c>contato</c>, ...); a resposta da API devolve o PascalCase (<c>Lead</c>, <c>Negociacao</c>).
/// Nao ha maquina de estados: qualquer etapa pode ir para qualquer outra (PUT).
/// </summary>
public static class PipelineEtapas
{
    /// <summary>Na ordem do funil.</summary>
    public static readonly IReadOnlyList<string> Validas =
        ["lead", "contato", "proposta", "negociacao", "ganho", "perdido"];

    /// <summary>Tamanho da coluna etapa_funil (VARCHAR(50)).</summary>
    public const int TamanhoMaximo = 50;

    /// <summary>Trim + minusculas. Null/vazio vira null. Nao confere se a etapa existe.</summary>
    public static string? Normalizar(string? valor)
    {
        var limpo = valor?.Trim().ToLowerInvariant();
        return string.IsNullOrEmpty(limpo) ? null : limpo;
    }

    /// <summary>True se o texto (sem diferenciar caixa nem espacos nas pontas) e uma etapa do funil.</summary>
    public static bool EhValida(string? valor)
    {
        var codigo = Normalizar(valor);
        return codigo is not null && Validas.Contains(codigo);
    }

    /// <summary>
    /// Codigo guardado -> PascalCase da resposta. Dado antigo fora da lista (a tabela nao tem CHECK) NAO quebra:
    /// devolve o texto guardado como esta, para a tela mostrar em "Outras" e o usuario corrigir pelo PUT.
    /// </summary>
    public static string ParaResposta(string guardado)
    {
        var codigo = Normalizar(guardado);
        return codigo is not null && Validas.Contains(codigo)
            ? char.ToUpperInvariant(codigo[0]) + codigo[1..]
            : guardado;
    }
}
