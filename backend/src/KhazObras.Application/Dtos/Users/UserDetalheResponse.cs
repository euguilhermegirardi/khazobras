namespace KhazObras.Application.Dtos.Users;

/// <summary>Detalhe do usuario para o Master: mesmos campos de <see cref="UserResponse"/> mais as obras vinculadas.</summary>
public sealed record UserDetalheResponse(
    Guid Id,
    string Name,
    string Email,
    string Role,
    bool IsActive,
    DateTime CreatedAt,
    IReadOnlyList<UserObraResumoResponse> Obras);
