namespace KhazObras.Application.Dtos.Obras;

/// <summary>
/// Obra para Admin/Master e para o Client da propria obra. <c>ClienteNome</c> e o nome do contratante (texto livre, informativo);
/// nao e custo nem margem, entao o Client pode ve-lo. Fica por ultimo para nao mudar a ordem dos demais parametros.
/// </summary>
public sealed record ObraResponse(
    Guid Id,
    string Nome,
    string? Endereco,
    decimal ValorContratado,
    DateOnly? DataInicio,
    DateOnly? DataPrevisaoTermino,
    string Status,
    DateTime CreatedAt,
    string? ClienteNome = null);
