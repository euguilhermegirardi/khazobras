namespace KhazObras.Application.Dtos.Prestadores;

/// <summary>
/// Prestador de uma obra. <c>ValorContrato</c> e valor interno da obra: so rotas Admin/Master devolvem este tipo
/// (nenhuma rota de cliente expoe prestadores).
/// </summary>
public sealed record PrestadorResponse(
    Guid Id,
    Guid ObraId,
    string Nome,
    string? Funcao,
    decimal? ValorContrato,
    DateTime CreatedAt,
    DateTime UpdatedAt);
