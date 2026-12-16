namespace KhazObras.Application.Dtos.Prestadores;

/// <summary>
/// Corpo do POST /obras/{obraId}/prestadores. A obra vem da rota (nunca do corpo). So <c>Nome</c> e obrigatorio.
/// </summary>
public sealed record CreatePrestadorRequest(string? Nome, string? Funcao, decimal? ValorContrato) : IPrestadorCampos;
