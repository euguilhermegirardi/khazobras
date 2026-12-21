using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Security.Tests.Fakes;

public sealed class FakeUserRepository : IUserRepository
{
    private readonly List<User> _users = [];

    public Task<User?> GetByEmailAsync(string email)
    {
        var user = _users.FirstOrDefault(u => u.Email == email);
        return Task.FromResult(user);
    }

    public Task<User?> GetByIdAsync(Guid id)
    {
        var user = _users.FirstOrDefault(u => u.Id == id);
        return Task.FromResult(user);
    }

    public Task<User> CreateAsync(User user)
    {
        if (_users.Any(u => u.Email == user.Email))
        {
            throw new EmailDuplicadoException();
        }

        _users.Add(user);
        return Task.FromResult(user);
    }

    public Task<IReadOnlyList<User>> GetAllAsync()
    {
        return Task.FromResult<IReadOnlyList<User>>(_users.AsReadOnly());
    }

    public Task SetAtivoAsync(Guid id, bool isActive)
    {
        var user = _users.FirstOrDefault(u => u.Id == id);
        if (user is not null)
        {
            user.IsActive = isActive;
        }

        return Task.CompletedTask;
    }

    public Task UpdatePasswordHashAsync(Guid id, string passwordHash)
    {
        var user = _users.FirstOrDefault(u => u.Id == id);
        if (user is not null)
        {
            user.PasswordHash = passwordHash;
            user.UpdatedAt = DateTime.UtcNow;
        }

        return Task.CompletedTask;
    }

    public Task<bool> ExisteMasterAsync()
    {
        return Task.FromResult(_users.Any(u => u.Role == UserRole.Master));
    }

    public Task<int> CountMastersAtivosAsync()
    {
        return Task.FromResult(_users.Count(u => u.Role == UserRole.Master && u.IsActive));
    }
}
