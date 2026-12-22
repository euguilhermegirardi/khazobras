namespace KhazObras.Application.Relatorios;

/// <summary>Limites do PDF consolidado (decisoes registradas no PLAN-09, "PDF consolidado, backend").</summary>
public static class RelatorioConsolidadoLimites
{
    /// <summary>Fotos com imagem embutida no total; as demais entram so como legenda.</summary>
    public const int MaxFotos = 60;

    /// <summary>RDOs no PDF; acima disso entram os mais recentes e uma nota.</summary>
    public const int MaxRdos = 400;

    /// <summary>Foto maior que isto (bytes lidos do armazenamento) vira "(imagem indisponivel)": limita a memoria da geracao.</summary>
    public const int MaxBytesPorFoto = 4 * 1024 * 1024;

    /// <summary>Soma das imagens em memoria numa geracao; passou disso, as fotos seguintes viram "(imagem indisponivel)".</summary>
    public const long MaxBytesTotalFotos = 80L * 1024 * 1024;

    /// <summary>Lado maximo (px) de uma foto no PDF; acima disso (ou sem cabecalho legivel) vira "(imagem indisponivel)". Protege contra decompression bomb.</summary>
    public const int MaxLadoFotoPx = 10_000;

    /// <summary>
    /// Area maxima (largura x altura) de uma foto no PDF, em pixels (25 megapixels; cobre cameras de 24 MP). Decodificada ocupa
    /// largura x altura x 4 bytes (25 MP = 100 MB por foto): com 1 geracao por vez, ~100 MB de decodificacao (planos de 512 MB).
    /// </summary>
    public const long MaxPixelsFoto = 25_000_000;

    /// <summary>
    /// Geracoes simultaneas na instancia (CPU e memoria). 1 porque o plano do Render e de 512 MB (decisao do dono, 21/12/2026):
    /// a segunda pessoa que pedir enquanto uma geracao roda espera <see cref="EsperaPorVaga"/> e recebe 429 com Retry-After.
    /// Em plano maior, pode subir para 2.
    /// </summary>
    public const int MaxGeracoesSimultaneas = 1;

    /// <summary>Quanto uma requisicao espera por vaga antes de receber 429.</summary>
    public static readonly TimeSpan EsperaPorVaga = TimeSpan.FromSeconds(5);

    /// <summary>Tempo total de uma geracao (consultas, fotos e PDF); estourou = 504.</summary>
    public static readonly TimeSpan TempoMaximo = TimeSpan.FromSeconds(60);

    /// <summary>Valor do cabecalho Retry-After (segundos) no 429.</summary>
    public const int RetryAfterSegundos = 10;
}

/// <summary>Nomes das secoes, na ordem do PDF. A auditoria grava so esta lista e contagens, nunca conteudo.</summary>
public static class RelatorioConsolidadoSecoes
{
    public static readonly IReadOnlyList<string> Nomes =
    [
        "capa",
        "resumo",
        "etapas",
        "medicoes",
        "contratos",
        "relatorios_mensais",
        "relatorio_fotografico",
        "projetos_documentos",
        "rdo"
    ];
}
