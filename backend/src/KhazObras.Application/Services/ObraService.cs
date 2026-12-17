using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Common;
using KhazObras.Application.Dtos.Obras;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Application.Services;

public sealed class ObraService
{
    private const string EntidadeAuditoria = "obra";

    private readonly IObraRepository _obraRepository;
    private readonly LogAuditoriaService _auditoria;

    public ObraService(IObraRepository obraRepository, LogAuditoriaService auditoria)
    {
        _obraRepository = obraRepository;
        _auditoria = auditoria;
    }

    /// <summary>Cria a obra e audita <c>obra_criada</c> (ator = id do token, so o id da obra, sem detalhes), depois da escrita.</summary>
    public async Task<ObraResponse> CreateAsync(CreateObraRequest request, Guid actorUserId)
    {
        var obra = new Obra
        {
            Id = Guid.NewGuid(),
            Nome = request.Nome,
            Endereco = request.Endereco,
            ValorContratado = request.ValorContratado,
            DataInicio = request.DataInicio,
            DataPrevisaoTermino = request.DataPrevisaoTermino,
            Status = ObraStatus.EmAndamento,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        var created = await _obraRepository.CreateAsync(obra);
        await _auditoria.RegistrarAsync(actorUserId, "obra_criada", EntidadeAuditoria, created.Id);
        return ToResponse(created);
    }

    public async Task<ObraResponse?> GetByIdAsync(Guid id)
    {
        var obra = await _obraRepository.GetByIdAsync(id);
        return obra is null ? null : ToResponse(obra);
    }

    public async Task<PagedResult<ObraResponse>> GetPagedAsync(int pageIndex, int pageSize)
    {
        var (items, totalItems) = await _obraRepository.GetPagedAsync(pageIndex, pageSize);
        return new PagedResult<ObraResponse>(totalItems, pageIndex, pageSize, items.Select(ToResponse).ToList());
    }

    private static ObraResponse ToResponse(Obra obra) => new(
        obra.Id, obra.Nome, obra.Endereco, obra.ValorContratado,
        obra.DataInicio, obra.DataPrevisaoTermino, obra.Status.ToString(), obra.CreatedAt);
}