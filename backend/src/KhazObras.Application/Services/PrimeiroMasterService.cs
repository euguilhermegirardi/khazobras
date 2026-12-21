using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Users;
using KhazObras.Application.Validators;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Application.Services;

public enum PrimeiroMasterStatus
{
    Criado,
    JaExisteMaster,
    Invalido,
    EmailDuplicado
}

/// <summary>Resultado da criacao do primeiro Master; <c>Erros</c> so vem preenchida em <c>Invalido</c> (nunca contem a senha).</summary>
public sealed record PrimeiroMasterResultado(PrimeiroMasterStatus Status, IReadOnlyList<string> Erros)
{
    public static PrimeiroMasterResultado De(PrimeiroMasterStatus status) => new(status, []);
}

/// <summary>
/// Regra da ferramenta de linha de comando que cria o PRIMEIRO Master (tools/ResetMasterPassword --criar).
/// Nao e registrada na API e nao ha endpoint para isso: so roda com acesso direto ao banco.
/// Usa o mesmo validator de criacao de usuario (nome, e-mail, senha forte) e o mesmo hasher do login.
/// Nunca grava nem devolve a senha em texto; so o hash vai ao banco.
/// </summary>
public sealed class PrimeiroMasterService
{
    private readonly IUserRepository _userRepository;
    private readonly IPasswordHasher _passwordHasher;
    private readonly CreateUserRequestValidator _validator = new();

    public PrimeiroMasterService(IUserRepository userRepository, IPasswordHasher passwordHasher)
    {
        _userRepository = userRepository;
        _passwordHasher = passwordHasher;
    }

    /// <summary>True se existe qualquer Master (ativo ou nao). Neste caso a criacao e recusada.</summary>
    public Task<bool> ExisteMasterAsync() => _userRepository.ExisteMasterAsync();

    public async Task<PrimeiroMasterResultado> CriarAsync(string nome, string email, string senha)
    {
        if (await _userRepository.ExisteMasterAsync())
        {
            return PrimeiroMasterResultado.De(PrimeiroMasterStatus.JaExisteMaster);
        }

        var request = new CreateUserRequest(nome.Trim(), email.Trim(), senha, "master");
        var validacao = await _validator.ValidateAsync(request);
        if (!validacao.IsValid)
        {
            var erros = validacao.Errors.Select(e => e.ErrorMessage).Distinct().ToList();
            return new PrimeiroMasterResultado(PrimeiroMasterStatus.Invalido, erros);
        }

        var agora = DateTime.UtcNow;
        var user = new User
        {
            Id = Guid.NewGuid(),
            Name = request.Name,
            Email = request.Email,
            PasswordHash = _passwordHasher.Hash(senha),
            Role = UserRole.Master,
            InvitedByUserId = null,
            IsActive = true,
            CreatedAt = agora,
            UpdatedAt = agora
        };

        try
        {
            await _userRepository.CreateAsync(user);
        }
        catch (EmailDuplicadoException)
        {
            return PrimeiroMasterResultado.De(PrimeiroMasterStatus.EmailDuplicado);
        }

        return PrimeiroMasterResultado.De(PrimeiroMasterStatus.Criado);
    }
}
