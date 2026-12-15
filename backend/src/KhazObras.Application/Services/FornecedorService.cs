using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Fornecedores;
using KhazObras.Application.Validators;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

public sealed class FornecedorService
{
    private const string EntidadeAuditoria = "fornecedor";

    private readonly IFornecedorRepository _repository;
    private readonly IUserRepository _userRepository;
    private readonly LogAuditoriaService _auditoria;

    public FornecedorService(IFornecedorRepository repository, IUserRepository userRepository, LogAuditoriaService auditoria)
    {
        _repository = repository;
        _userRepository = userRepository;
        _auditoria = auditoria;
    }

    public async Task<IReadOnlyList<FornecedorResponse>> GetAllAsync(FornecedorFiltro filtro, CancellationToken ct = default)
    {
        var limpo = new FornecedorFiltro(
            EmpresaService.Limpar(filtro.Busca), filtro.Ativo, EmpresaService.Limpar(filtro.Categoria));
        var fornecedores = await _repository.GetAllAsync(limpo, ct);
        return fornecedores.Select(ToResponse).ToList();
    }

    public async Task<FornecedorResponse?> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var fornecedor = await _repository.GetByIdAsync(id, ct);
        return fornecedor is null ? null : ToResponse(fornecedor);
    }

    public async Task<bool> ExisteAsync(Guid id, CancellationToken ct = default) =>
        await _repository.GetByIdAsync(id, ct) is not null;

    /// <summary>
    /// Ordem: ator existe (senao 401, pois a auditoria tem FK para users) -> CNPJ/CPF duplicado (409) -> grava.
    /// A checagem de duplicidade e aplicativa (sem indice unico): duas requisicoes simultaneas com o mesmo
    /// documento ainda podem passar as duas (corrida aceita; tela interna, poucos usuarios).
    /// </summary>
    public async Task<FornecedorResultado> CreateAsync(CreateFornecedorRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new FornecedorResultado(FornecedorStatus.AtorInexistente);
        }

        var documento = EmpresaService.Limpar(request.CnpjCpf);
        if (await DocumentoDuplicadoAsync(documento, null, ct))
        {
            return new FornecedorResultado(FornecedorStatus.DocumentoDuplicado);
        }

        var agora = DateTime.UtcNow;
        var created = await _repository.CreateAsync(new Fornecedor
        {
            Id = Guid.NewGuid(),
            Nome = request.Nome!.Trim(),
            CnpjCpf = documento,
            Contato = EmpresaService.Limpar(request.Contato),
            Categoria = EmpresaService.Limpar(request.Categoria),
            Ativo = request.Ativo ?? true,
            CreatedAt = agora,
            UpdatedAt = agora
        }, ct);

        // Auditoria so com o id (sem nome, documento nem contato).
        await _auditoria.RegistrarAsync(actorUserId, "fornecedor_criado", EntidadeAuditoria, created.Id);

        return new FornecedorResultado(FornecedorStatus.Ok, ToResponse(created));
    }

    public async Task<FornecedorResultado> UpdateAsync(Guid id, UpdateFornecedorRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new FornecedorResultado(FornecedorStatus.AtorInexistente);
        }

        var atual = await _repository.GetByIdAsync(id, ct);
        if (atual is null)
        {
            return new FornecedorResultado(FornecedorStatus.NaoEncontrado);
        }

        var documento = EmpresaService.Limpar(request.CnpjCpf);
        if (await DocumentoDuplicadoAsync(documento, id, ct))
        {
            return new FornecedorResultado(FornecedorStatus.DocumentoDuplicado);
        }

        var ativoAnterior = atual.Ativo;
        var novoAtivo = request.Ativo!.Value;

        var updated = await _repository.UpdateAsync(new Fornecedor
        {
            Id = id,
            Nome = request.Nome!.Trim(),
            CnpjCpf = documento,
            Contato = EmpresaService.Limpar(request.Contato),
            Categoria = EmpresaService.Limpar(request.Categoria),
            Ativo = novoAtivo,
            UpdatedAt = DateTime.UtcNow
        }, ct);

        if (updated is null)
        {
            return new FornecedorResultado(FornecedorStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "fornecedor_atualizado", EntidadeAuditoria, id);
        if (ativoAnterior != novoAtivo)
        {
            await _auditoria.RegistrarAsync(
                actorUserId, novoAtivo ? "fornecedor_ativado" : "fornecedor_desativado", EntidadeAuditoria, id);
        }

        return new FornecedorResultado(FornecedorStatus.Ok, ToResponse(updated));
    }

    public async Task<FornecedorResultado> DeleteAsync(Guid id, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new FornecedorResultado(FornecedorStatus.AtorInexistente);
        }

        if (!await _repository.DeleteAsync(id, ct))
        {
            return new FornecedorResultado(FornecedorStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "fornecedor_removido", EntidadeAuditoria, id);
        return new FornecedorResultado(FornecedorStatus.Ok);
    }

    private async Task<bool> DocumentoDuplicadoAsync(string? documento, Guid? ignorarId, CancellationToken ct) =>
        documento is not null &&
        await _repository.ExisteDocumentoAsync(DocumentoRegras.SomenteDigitos(documento), ignorarId, ct);

    private static FornecedorResponse ToResponse(Fornecedor f) =>
        new(f.Id, f.Nome, f.CnpjCpf, f.Contato, f.Categoria, f.Ativo, f.CreatedAt, f.UpdatedAt);
}
