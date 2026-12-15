namespace KhazObras.Application.Dtos.Users;

/// <summary>
/// Corpo do POST /users/me/senha. Nao ha campo de usuario: o alvo e sempre o dono do token.
/// Nunca registrar este objeto em log.
/// </summary>
public sealed record ChangePasswordRequest(string? SenhaAtual, string? NovaSenha);
