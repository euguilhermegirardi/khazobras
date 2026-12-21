using KhazObras.Domain.Entities;

namespace KhazObras.Application.Abstractions;

public interface IUserRepository
{
    Task<User?> GetByEmailAsync(string email);
    Task<User?> GetByIdAsync(Guid id);

    /// <exception cref="EmailDuplicadoException">E-mail ja cadastrado (UNIQUE).</exception>
    Task<User> CreateAsync(User user);

    Task<IReadOnlyList<User>> GetAllAsync();

    /// <summary>Liga/desliga o login do usuario (coluna is_active). Idempotente.</summary>
    Task SetAtivoAsync(Guid id, bool isActive);

    /// <summary>Troca so o hash da senha (e updated_at) do usuario. Nunca recebe senha em texto.</summary>
    Task UpdatePasswordHashAsync(Guid id, string passwordHash);

    /// <summary>Quantidade de usuarios Master ativos (protege contra ficar sem nenhum Master).</summary>
    Task<int> CountMastersAtivosAsync();

    /// <summary>Existe algum Master, ativo ou nao (usado pela ferramenta que cria o primeiro Master).</summary>
    Task<bool> ExisteMasterAsync();
}
