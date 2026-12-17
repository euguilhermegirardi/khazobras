using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Etapas;
using System.Text.Json;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

public sealed class EtapaService
{
    private const string EntidadeAuditoria = "etapa";

    private readonly IEtapaRepository _etapaRepository;
    private readonly LogAuditoriaService _auditoria;

    public EtapaService(IEtapaRepository etapaRepository, LogAuditoriaService auditoria)
    {
        _etapaRepository = etapaRepository;
        _auditoria = auditoria;
    }

    /// <summary>Cria a etapa e audita <c>etapa_criada</c> (ator = id do token; detalhes so com <c>{ obraId }</c>), depois da escrita.</summary>
    public async Task<EtapaResponse> CreateAsync(CreateEtapaRequest request, Guid actorUserId)
    {
        var etapa = new Etapa
        {
            Id = Guid.NewGuid(),
            ObraId = request.ObraId,
            Nome = request.Nome,
            Ordem = request.Ordem,
            PercentualPeso = request.PercentualPeso,
            DataInicioPrevista = request.DataInicioPrevista,
            DataFimPrevista = request.DataFimPrevista,
            Status = "nao_iniciada",
            PercentualConcluido = 0m,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        var created = await _etapaRepository.CreateAsync(etapa);
        await RegistrarAsync(actorUserId, "etapa_criada", created.Id, created.ObraId);
        return ToResponse(created);
    }

    // Detalhes so com o id da obra (sem nome da etapa, datas nem percentuais).
    private Task RegistrarAsync(Guid actorUserId, string acao, Guid etapaId, Guid obraId) =>
        _auditoria.RegistrarAsync(actorUserId, acao, EntidadeAuditoria, etapaId, JsonSerializer.Serialize(new { obraId }));

    /// <summary>
    /// Atualiza a etapa presa a obra ja autorizada pelo endpoint. Devolve null se a etapa nao for dessa obra.
    /// Nao altera Id, ObraId nem CreatedAt.
    /// </summary>
    public async Task<EtapaResponse?> UpdateAsync(Guid id, Guid obraId, UpdateEtapaRequest request, Guid actorUserId)
    {
        var atual = await _etapaRepository.GetByIdAndObraAsync(id, obraId);
        if (atual is null)
        {
            return null;
        }

        var atualizada = new Etapa
        {
            Id = atual.Id,
            ObraId = atual.ObraId,
            Nome = request.Nome.Trim(),
            Ordem = request.Ordem,
            PercentualPeso = request.PercentualPeso,
            DataInicioPrevista = request.DataInicioPrevista,
            DataFimPrevista = request.DataFimPrevista,
            DataInicioReal = request.DataInicioReal,
            DataFimReal = request.DataFimReal,
            Status = request.Status,
            PercentualConcluido = request.PercentualConcluido,
            CreatedAt = atual.CreatedAt,
            UpdatedAt = DateTime.UtcNow
        };

        var atualizou = await _etapaRepository.UpdateAsync(atualizada);
        if (!atualizou)
        {
            return null;
        }

        await RegistrarAsync(actorUserId, "etapa_atualizada", id, obraId);
        return ToResponse(atualizada);
    }

    /// <summary>Resolve so a obra da etapa (query enxuta); o endpoint valida o acesso a ela antes de ler a etapa.</summary>
    public Task<Guid?> ResolveEtapaAsync(Guid id) => _etapaRepository.GetObraIdByIdAsync(id);

    /// <summary>Devolve null se a etapa nao existir ou nao pertencer a obra informada (a mesma que foi autorizada).</summary>
    public async Task<EtapaResponse?> GetByIdAndObraAsync(Guid id, Guid obraId)
    {
        var etapa = await _etapaRepository.GetByIdAndObraAsync(id, obraId);
        return etapa is null ? null : ToResponse(etapa);
    }

    public async Task<IReadOnlyList<EtapaResponse>> GetByObraIdAsync(Guid obraId)
    {
        var etapas = await _etapaRepository.GetByObraIdAsync(obraId);
        return etapas.Select(ToResponse).ToList();
    }

    private static EtapaResponse ToResponse(Etapa e) => new(
        e.Id, e.ObraId, e.Nome, e.Ordem, e.PercentualPeso,
        e.DataInicioPrevista, e.DataInicioReal, e.DataFimPrevista, e.DataFimReal,
        e.Status, e.CreatedAt, e.PercentualConcluido);
}