using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Users;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Application.Services;

public enum UserOperationStatus
{
    Ok,
    NotFound,
    Conflict
}

/// <summary>Resultado de uma operacao de gestao de usuarios; <c>Message</c> so e usada no 409.</summary>
public sealed record UserOperationResult(UserOperationStatus Status, string? Message = null)
{
    public static UserOperationResult Ok() => new(UserOperationStatus.Ok);
    public static UserOperationResult NotFound() => new(UserOperationStatus.NotFound);
    public static UserOperationResult Conflict(string message) => new(UserOperationStatus.Conflict, message);
}

public enum ChangePasswordStatus
{
    Ok,
    UsuarioNaoEncontrado,
    UsuarioInativo,
    SenhaAtualIncorreta
}

public sealed class UserService
{
    private const string EntidadeAuditoria = "user";

    private readonly IUserRepository _userRepository;
    private readonly IUserObraRepository _userObraRepository;
    private readonly IObraRepository _obraRepository;
    private readonly IPasswordHasher _passwordHasher;
    private readonly LogAuditoriaService _auditoria;

    public UserService(
        IUserRepository userRepository,
        IUserObraRepository userObraRepository,
        IObraRepository obraRepository,
        IPasswordHasher passwordHasher,
        LogAuditoriaService auditoria)
    {
        _userRepository = userRepository;
        _userObraRepository = userObraRepository;
        _obraRepository = obraRepository;
        _passwordHasher = passwordHasher;
        _auditoria = auditoria;
    }

    /// <exception cref="EmailDuplicadoException">E-mail ja cadastrado (vira 409 na API).</exception>
    public async Task<UserResponse> CreateAsync(CreateUserRequest request, Guid createdByUserId)
    {
        var existing = await _userRepository.GetByEmailAsync(request.Email);
        if (existing is not null)
        {
            throw new EmailDuplicadoException();
        }

        var user = new User
        {
            Id = Guid.NewGuid(),
            Name = request.Name,
            Email = request.Email,
            PasswordHash = _passwordHasher.Hash(request.Password),
            Role = Enum.Parse<UserRole>(request.Role, ignoreCase: true),
            InvitedByUserId = createdByUserId,
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        var created = await _userRepository.CreateAsync(user);

        // Nunca grava senha nem hash na auditoria: so o perfil criado.
        await _auditoria.RegistrarAsync(
            createdByUserId, "usuario_criado", EntidadeAuditoria, created.Id,
            JsonSerializer.Serialize(new { role = created.Role.ToString() }));

        return new UserResponse(created.Id, created.Name, created.Email, created.Role.ToString(), created.IsActive, created.CreatedAt);
    }

    /// <summary>
    /// Troca a PROPRIA senha: <paramref name="userId"/> vem sempre do token, nunca do corpo. Confere a senha atual
    /// com o mesmo hasher do login e grava so o novo hash. A auditoria nao leva senha nem hash.
    /// Token ja emitido nao e revogado (V1).
    /// </summary>
    public async Task<ChangePasswordStatus> ChangeOwnPasswordAsync(Guid userId, string senhaAtual, string novaSenha)
    {
        var user = await _userRepository.GetByIdAsync(userId);
        if (user is null)
        {
            return ChangePasswordStatus.UsuarioNaoEncontrado;
        }

        // Conta desativada nao altera credenciais, mesmo com JWT ainda dentro do prazo.
        if (!user.IsActive)
        {
            return ChangePasswordStatus.UsuarioInativo;
        }

        if (!_passwordHasher.Verify(user.PasswordHash, senhaAtual))
        {
            // Tentativa falha auditada (sinal de sessao roubada tentando assumir a conta): sem detalhes, sem senha nem hash.
            await _auditoria.RegistrarAsync(userId, "senha_alteracao_falhou", EntidadeAuditoria, userId);
            return ChangePasswordStatus.SenhaAtualIncorreta;
        }

        await _userRepository.UpdatePasswordHashAsync(userId, _passwordHasher.Hash(novaSenha));

        await _auditoria.RegistrarAsync(userId, "senha_alterada", EntidadeAuditoria, userId);

        return ChangePasswordStatus.Ok;
    }

    public async Task<UserDetalheResponse?> GetDetalheAsync(Guid id)
    {
        var user = await _userRepository.GetByIdAsync(id);
        if (user is null)
        {
            return null;
        }

        var obras = await _userObraRepository.GetObrasForUserAsync(id);

        return new UserDetalheResponse(
            user.Id, user.Name, user.Email, user.Role.ToString(), user.IsActive, user.CreatedAt, obras);
    }

    /// <summary>
    /// Desativa/reativa o login. Idempotente (sem mudanca = Ok e sem nova auditoria). Desativar exige que nao seja
    /// o proprio Master e que reste ao menos um Master ativo.
    /// </summary>
    public async Task<UserOperationResult> SetAtivoAsync(Guid id, bool isActive, Guid actorUserId)
    {
        var user = await _userRepository.GetByIdAsync(id);
        if (user is null)
        {
            return UserOperationResult.NotFound();
        }

        if (user.IsActive == isActive)
        {
            return UserOperationResult.Ok();
        }

        if (!isActive)
        {
            if (id == actorUserId)
            {
                return UserOperationResult.Conflict("Voce nao pode desativar o proprio usuario.");
            }

            if (user.Role == UserRole.Master && await _userRepository.CountMastersAtivosAsync() <= 1)
            {
                return UserOperationResult.Conflict("O sistema nao pode ficar sem nenhum Master ativo.");
            }
        }

        await _userRepository.SetAtivoAsync(id, isActive);

        await _auditoria.RegistrarAsync(
            actorUserId, isActive ? "usuario_reativado" : "usuario_desativado", EntidadeAuditoria, id);

        return UserOperationResult.Ok();
    }

    /// <summary>Vincula usuario a obra. Usuario ou obra inexistente = NotFound; vinculo repetido = Ok sem duplicar.</summary>
    public async Task<UserOperationResult> LinkObraAsync(Guid userId, Guid obraId, Guid actorUserId)
    {
        if (await _userRepository.GetByIdAsync(userId) is null || await _obraRepository.GetByIdAsync(obraId) is null)
        {
            return UserOperationResult.NotFound();
        }

        var criado = await _userObraRepository.LinkAsync(userId, obraId);
        if (criado)
        {
            await _auditoria.RegistrarAsync(
                actorUserId, "usuario_vinculado_obra", EntidadeAuditoria, userId,
                JsonSerializer.Serialize(new { obraId }));
        }

        return UserOperationResult.Ok();
    }

    /// <summary>Remove o vinculo usuario-obra. Vinculo inexistente = NotFound.</summary>
    public async Task<UserOperationResult> UnlinkObraAsync(Guid userId, Guid obraId, Guid actorUserId)
    {
        var removido = await _userObraRepository.UnlinkAsync(userId, obraId);
        if (!removido)
        {
            return UserOperationResult.NotFound();
        }

        await _auditoria.RegistrarAsync(
            actorUserId, "usuario_desvinculado_obra", EntidadeAuditoria, userId,
            JsonSerializer.Serialize(new { obraId }));

        return UserOperationResult.Ok();
    }
}
