using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Administracao;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

public sealed class EmpresaService
{
    private const string EntidadeAuditoria = "empresa";

    private readonly IEmpresaRepository _repository;
    private readonly IUserRepository _userRepository;
    private readonly LogAuditoriaService _auditoria;

    public EmpresaService(IEmpresaRepository repository, IUserRepository userRepository, LogAuditoriaService auditoria)
    {
        _repository = repository;
        _userRepository = userRepository;
        _auditoria = auditoria;
    }

    /// <summary>Dados da empresa; se ainda nao cadastrada, um objeto vazio (sem 404).</summary>
    public async Task<EmpresaResponse> GetAsync(CancellationToken ct = default)
    {
        var empresa = await _repository.GetAsync(ct);
        return empresa is null
            ? new EmpresaResponse(string.Empty, null, null, null, null, null, null, null)
            : ToResponse(empresa);
    }

    /// <summary>
    /// Upsert da linha unica. A primeira escrita cria; as seguintes atualizam. Devolve null quando o ator do token
    /// nao existe mais (o handler responde 401): updated_by e a auditoria tem FK para users, entao gravar daria 500.
    /// </summary>
    public async Task<EmpresaResponse?> SaveAsync(SaveEmpresaRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return null;
        }

        var jaExistia = await _repository.GetAsync(ct) is not null;

        var saved = await _repository.UpsertAsync(new Empresa
        {
            Nome = request.Nome!.Trim(),
            CnpjCpf = Limpar(request.CnpjCpf),
            EngenheiroResponsavel = Limpar(request.EngenheiroResponsavel),
            Crea = Limpar(request.Crea),
            Telefone = Limpar(request.Telefone),
            Email = Limpar(request.Email),
            Endereco = Limpar(request.Endereco),
            UpdatedAt = DateTime.UtcNow,
            UpdatedBy = actorUserId
        }, ct);

        // Sem dados da empresa na auditoria: so se foi a primeira gravacao.
        await _auditoria.RegistrarAsync(
            actorUserId, "empresa_atualizada", EntidadeAuditoria, null,
            JsonSerializer.Serialize(new { primeiraGravacao = !jaExistia }));

        return ToResponse(saved);
    }

    internal static string? Limpar(string? valor)
    {
        var trimmed = valor?.Trim();
        return string.IsNullOrEmpty(trimmed) ? null : trimmed;
    }

    private static EmpresaResponse ToResponse(Empresa e) => new(
        e.Nome, e.CnpjCpf, e.EngenheiroResponsavel, e.Crea, e.Telefone, e.Email, e.Endereco, e.UpdatedAt);
}
