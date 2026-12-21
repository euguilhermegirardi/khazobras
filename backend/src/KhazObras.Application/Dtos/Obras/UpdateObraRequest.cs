namespace KhazObras.Application.Dtos.Obras;

/// <summary>
/// Corpo do PUT /obras/{id}: substituicao completa dos campos editaveis (omitido = null para os opcionais, inclusive
/// <c>ClienteNome</c>: ausente, null, vazio ou so espacos limpa o cliente da obra).
/// <c>Status</c> e obrigatorio, em snake_case: em_andamento, concluida ou pausada.
/// </summary>
public sealed record UpdateObraRequest(
    string? Nome,
    string? Endereco,
    decimal ValorContratado,
    DateOnly? DataInicio,
    DateOnly? DataPrevisaoTermino,
    string? Status,
    string? ClienteNome = null) : IObraCampos;
