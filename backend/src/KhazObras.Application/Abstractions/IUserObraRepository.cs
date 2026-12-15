using KhazObras.Application.Dtos.Users;

namespace KhazObras.Application.Abstractions;

public interface IUserObraRepository
{
    /// <summary>Cria o vinculo. Idempotente: devolve true se criou, false se ja existia.</summary>
    Task<bool> LinkAsync(Guid userId, Guid obraId);

    /// <summary>Remove o vinculo. Devolve false se ele nao existia.</summary>
    Task<bool> UnlinkAsync(Guid userId, Guid obraId);

    Task<bool> HasAccessAsync(Guid userId, Guid obraId);
    Task<IReadOnlyList<Guid>> GetObraIdsForUserAsync(Guid userId);

    /// <summary>Obras vinculadas ao usuario (id e nome), ordenadas por nome.</summary>
    Task<IReadOnlyList<UserObraResumoResponse>> GetObrasForUserAsync(Guid userId);
}
