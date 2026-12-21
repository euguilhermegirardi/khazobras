using System.Text.Json;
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
    private readonly IUserRepository _userRepository;
    private readonly LogAuditoriaService _auditoria;

    public ObraService(IObraRepository obraRepository, IUserRepository userRepository, LogAuditoriaService auditoria)
    {
        _obraRepository = obraRepository;
        _userRepository = userRepository;
        _auditoria = auditoria;
    }

    /// <summary>
    /// Cria a obra e audita <c>obra_criada</c> (ator = id do token, so o id da obra, sem detalhes), depois da escrita.
    /// Devolve null se o ator do token nao existe mais (o endpoint responde 401; nada e gravado, porque a FK da auditoria
    /// quebraria depois da escrita).
    /// </summary>
    public async Task<ObraResponse?> CreateAsync(CreateObraRequest request, Guid actorUserId)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return null;
        }

        var obra = new Obra
        {
            Id = Guid.NewGuid(),
            Nome = request.Nome,
            Endereco = request.Endereco,
            ClienteNome = NormalizarClienteNome(request.ClienteNome),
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

    /// <summary>
    /// Substitui os campos editaveis (nome, endereco, cliente, valor contratado, datas, status; cliente ausente = limpa) e audita <c>obra_atualizada</c> com
    /// so os NOMES dos campos que mudaram (nunca os valores). Nada e apagado: mudar o status nao mexe em etapas, medicoes,
    /// financeiro etc. Reduzir o valor contratado abaixo do ja medido e permitido (os calculos aceitam saldo negativo).
    /// </summary>
    public async Task<ObraAtualizacaoResultado> UpdateAsync(Guid id, UpdateObraRequest request, Guid actorUserId)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new ObraAtualizacaoResultado(ObraAtualizacaoStatus.AtorInexistente, null);
        }

        var atual = await _obraRepository.GetByIdAsync(id);
        if (atual is null)
        {
            return new ObraAtualizacaoResultado(ObraAtualizacaoStatus.NaoEncontrada, null);
        }

        // O validator ja garantiu o status; a falha aqui seria bug de chamada.
        if (!TryParseStatus(request.Status, out var novoStatus))
        {
            throw new ArgumentException("Status invalido.", nameof(request));
        }

        var nova = new Obra
        {
            Id = id,
            Nome = request.Nome!,
            Endereco = request.Endereco,
            ClienteNome = NormalizarClienteNome(request.ClienteNome),
            ValorContratado = request.ValorContratado,
            DataInicio = request.DataInicio,
            DataPrevisaoTermino = request.DataPrevisaoTermino,
            Status = novoStatus,
            CreatedAt = atual.CreatedAt,
            UpdatedAt = DateTime.UtcNow
        };

        var atualizada = await _obraRepository.UpdateAsync(nova);
        if (atualizada is null)
        {
            return new ObraAtualizacaoResultado(ObraAtualizacaoStatus.NaoEncontrada, null);
        }

        var detalhes = JsonSerializer.Serialize(new { campos = CamposAlterados(atual, atualizada) });
        await _auditoria.RegistrarAsync(actorUserId, "obra_atualizada", EntidadeAuditoria, id, detalhes);
        return new ObraAtualizacaoResultado(ObraAtualizacaoStatus.Ok, ToResponse(atualizada));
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

    /// <summary>Obras vinculadas ao usuario (Client), filtradas no SQL pelo vinculo, mais novas primeiro, ate o teto.</summary>
    public async Task<PagedResult<ObraResponse>> GetByUserAsync(Guid userId, int pageIndex, int pageSize)
    {
        var (items, totalItems) = await _obraRepository.GetPagedByUserAsync(userId, pageIndex, pageSize);
        return new PagedResult<ObraResponse>(totalItems, pageIndex, pageSize, items.Select(ToResponse).ToList());
    }

    /// <summary>Status do corpo (snake_case, igual ao enum do Postgres), comparacao exata.</summary>
    public static bool TryParseStatus(string? valor, out ObraStatus status)
    {
        switch (valor)
        {
            case "em_andamento":
                status = ObraStatus.EmAndamento;
                return true;
            case "concluida":
                status = ObraStatus.Concluida;
                return true;
            case "pausada":
                status = ObraStatus.Pausada;
                return true;
            default:
                status = default;
                return false;
        }
    }

    /// <summary>
    /// Cliente/contratante (texto livre, so informativo): apara e transforma vazio/so espacos em null. No PUT, ausente tambem
    /// vira null (substituicao completa). O validator ja recusou controle, bidi e mais de 150 caracteres.
    /// </summary>
    public static string? NormalizarClienteNome(string? valor)
    {
        var aparado = valor?.Trim();
        return string.IsNullOrEmpty(aparado) ? null : aparado;
    }

    private static List<string> CamposAlterados(Obra antes, Obra depois)
    {
        var campos = new List<string>();
        if (antes.Nome != depois.Nome) campos.Add("nome");
        if (antes.Endereco != depois.Endereco) campos.Add("endereco");
        if (antes.ClienteNome != depois.ClienteNome) campos.Add("clienteNome");
        if (antes.ValorContratado != depois.ValorContratado) campos.Add("valorContratado");
        if (antes.DataInicio != depois.DataInicio) campos.Add("dataInicio");
        if (antes.DataPrevisaoTermino != depois.DataPrevisaoTermino) campos.Add("dataPrevisaoTermino");
        if (antes.Status != depois.Status) campos.Add("status");
        return campos;
    }

    private static ObraResponse ToResponse(Obra obra) => new(
        obra.Id, obra.Nome, obra.Endereco, obra.ValorContratado,
        obra.DataInicio, obra.DataPrevisaoTermino, obra.Status.ToString(), obra.CreatedAt, obra.ClienteNome);
}

public enum ObraAtualizacaoStatus
{
    Ok,
    NaoEncontrada,
    AtorInexistente
}

public sealed record ObraAtualizacaoResultado(ObraAtualizacaoStatus Status, ObraResponse? Obra);
