namespace KhazObras.Application.Dtos.Users;

/// <summary>Obra vinculada a um usuario: so id e nome (nenhum valor financeiro).</summary>
public sealed record UserObraResumoResponse(Guid Id, string Nome);
