namespace KhazObras.Application.Dtos.Prestadores;

/// <summary>
/// Corpo do PUT /obras/{obraId}/prestadores/{id} (substitui todos os campos; omitido = sem valor).
/// So <c>Nome</c> e obrigatorio.
/// </summary>
public sealed record UpdatePrestadorRequest(string? Nome, string? Funcao, decimal? ValorContrato) : IPrestadorCampos;
