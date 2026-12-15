namespace KhazObras.Application.Dtos.Users;

/// <summary>
/// Corpo de PATCH /users/{id}/ativo. <c>IsActive</c> e anulavel de proposito: corpo {} ou sem o campo
/// nao pode virar "false" por padrao (desativaria o usuario sem querer); o validator devolve 400.
/// </summary>
public sealed record UpdateUserAtivoRequest(bool? IsActive);
