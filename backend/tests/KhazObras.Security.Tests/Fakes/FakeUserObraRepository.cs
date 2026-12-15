using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Users;

namespace KhazObras.Security.Tests.Fakes;

public sealed class FakeUserObraRepository : IUserObraRepository
{
    private readonly Dictionary<(Guid UserId, Guid ObraId), bool> _userObraLinks = [];

    /// <summary>Nomes das obras para <see cref="GetObrasForUserAsync"/> (o fake nao conhece o repositorio de obras).</summary>
    public Dictionary<Guid, string> NomesDeObra { get; } = [];

    public int TotalDeVinculos => _userObraLinks.Count;

    /// <summary>Ids dos usuarios vinculados a obra (para o fake de notificacoes simular o JOIN do SQL).</summary>
    public IReadOnlyList<Guid> UsuariosDaObra(Guid obraId) =>
        _userObraLinks.Keys.Where(k => k.ObraId == obraId).Select(k => k.UserId).ToList();

    public Task<bool> LinkAsync(Guid userId, Guid obraId)
    {
        return Task.FromResult(_userObraLinks.TryAdd((userId, obraId), true));
    }

    public Task<bool> UnlinkAsync(Guid userId, Guid obraId)
    {
        return Task.FromResult(_userObraLinks.Remove((userId, obraId)));
    }

    public Task<bool> HasAccessAsync(Guid userId, Guid obraId)
    {
        var hasAccess = _userObraLinks.ContainsKey((userId, obraId));
        return Task.FromResult(hasAccess);
    }

    public Task<IReadOnlyList<Guid>> GetObraIdsForUserAsync(Guid userId)
    {
        var obraIds = _userObraLinks
            .Where(kvp => kvp.Key.UserId == userId)
            .Select(kvp => kvp.Key.ObraId)
            .ToList()
            .AsReadOnly();

        return Task.FromResult((IReadOnlyList<Guid>)obraIds);
    }

    public Task<IReadOnlyList<UserObraResumoResponse>> GetObrasForUserAsync(Guid userId)
    {
        var obras = _userObraLinks.Keys
            .Where(k => k.UserId == userId)
            .Select(k => new UserObraResumoResponse(k.ObraId, NomesDeObra.GetValueOrDefault(k.ObraId, "Obra")))
            .OrderBy(o => o.Nome)
            .ToList();

        return Task.FromResult<IReadOnlyList<UserObraResumoResponse>>(obras);
    }
}
