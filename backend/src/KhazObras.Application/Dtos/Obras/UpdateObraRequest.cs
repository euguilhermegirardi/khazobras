namespace KhazObras.Application.Dtos.Obras;

/// <summary>
/// Corpo do PUT /obras/{id}: substituicao completa dos campos editaveis (omitido = null para os opcionais).
/// <c>Status</c> e obrigatorio, em snake_case: em_andamento, concluida ou pausada.
/// </summary>
public sealed record UpdateObraRequest(
    string? Nome,
    string? Endereco,
    decimal ValorContratado,
    DateOnly? DataInicio,
    DateOnly? DataPrevisaoTermino,
    string? Status) : IObraCampos;
