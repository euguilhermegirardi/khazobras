using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Estoque;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

/// <summary>
/// Estoque por obra. O acesso a obra (404 da obra, <c>EnsureAccessAsync</c>) e decidido no endpoint, antes de chamar
/// este servico; aqui todo acesso a item leva o <c>obraId</c>. Movimentacoes sao imutaveis (sem editar nem remover).
/// </summary>
public sealed class EstoqueService
{
    private const string EntidadeItem = "estoque_item";
    private const string EntidadeMovimentacao = "estoque_movimentacao";

    /// <summary>Maximo de movimentacoes devolvidas no historico de um item (as mais recentes).</summary>
    public const int LimiteHistorico = 500;

    private readonly IEstoqueRepository _repository;
    private readonly IUserRepository _userRepository;
    private readonly LogAuditoriaService _auditoria;

    public EstoqueService(IEstoqueRepository repository, IUserRepository userRepository, LogAuditoriaService auditoria)
    {
        _repository = repository;
        _userRepository = userRepository;
        _auditoria = auditoria;
    }

    public async Task<IReadOnlyList<EstoqueItemResponse>> GetItensByObraIdAsync(Guid obraId, string? busca, CancellationToken ct = default)
    {
        var itens = await _repository.GetItensByObraIdAsync(obraId, EmpresaService.Limpar(busca), ct);
        return itens.Select(ToResponse).ToList();
    }

    public async Task<EstoqueItemResponse?> GetItemByIdAsync(Guid obraId, Guid itemId, CancellationToken ct = default)
    {
        var item = await _repository.GetItemByIdAsync(obraId, itemId, ct);
        return item is null ? null : ToResponse(item);
    }

    public async Task<bool> ExisteAsync(Guid obraId, Guid itemId, CancellationToken ct = default) =>
        await _repository.GetItemByIdAsync(obraId, itemId, ct) is not null;

    /// <summary>Historico do item (mais recentes primeiro, ate <see cref="LimiteHistorico"/>); null se o item nao e desta obra.</summary>
    public async Task<IReadOnlyList<EstoqueMovimentacaoResponse>?> GetMovimentacoesAsync(Guid obraId, Guid itemId, CancellationToken ct = default)
    {
        if (!await ExisteAsync(obraId, itemId, ct))
        {
            return null;
        }

        var movimentacoes = await _repository.GetMovimentacoesAsync(obraId, itemId, LimiteHistorico, ct);
        return movimentacoes.Select(ToResponse).ToList();
    }

    /// <summary>Ordem: ator existe (senao 401, pois a auditoria tem FK para users) -> grava -> audita so o id.</summary>
    public async Task<EstoqueResultado> CreateItemAsync(Guid obraId, CreateEstoqueItemRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new EstoqueResultado(EstoqueStatus.AtorInexistente);
        }

        var agora = DateTime.UtcNow;
        var created = await _repository.CreateItemAsync(new EstoqueItem
        {
            Id = Guid.NewGuid(),
            ObraId = obraId,
            Nome = request.Nome!.Trim(),
            Unidade = request.Unidade!.Trim(),
            QuantidadeAtual = 0,
            CreatedAt = agora,
            UpdatedAt = agora
        }, ct);

        await _auditoria.RegistrarAsync(actorUserId, "estoque_item_criado", EntidadeItem, created.Id);
        return new EstoqueResultado(EstoqueStatus.Ok, ToResponse(created));
    }

    public async Task<EstoqueResultado> UpdateItemAsync(Guid obraId, Guid itemId, UpdateEstoqueItemRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new EstoqueResultado(EstoqueStatus.AtorInexistente);
        }

        var updated = await _repository.UpdateItemAsync(new EstoqueItem
        {
            Id = itemId,
            ObraId = obraId,
            Nome = request.Nome!.Trim(),
            Unidade = request.Unidade!.Trim(),
            UpdatedAt = DateTime.UtcNow
        }, ct);

        if (updated is null)
        {
            return new EstoqueResultado(EstoqueStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "estoque_item_atualizado", EntidadeItem, itemId);
        return new EstoqueResultado(EstoqueStatus.Ok, ToResponse(updated));
    }

    public async Task<EstoqueResultado> DeleteItemAsync(Guid obraId, Guid itemId, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new EstoqueResultado(EstoqueStatus.AtorInexistente);
        }

        var status = await _repository.DeleteItemAsync(obraId, itemId, ct);
        switch (status)
        {
            case RemocaoItemStatus.NaoEncontrado:
                return new EstoqueResultado(EstoqueStatus.NaoEncontrado);
            case RemocaoItemStatus.TemMovimentacoes:
                return new EstoqueResultado(EstoqueStatus.TemMovimentacoes);
        }

        await _auditoria.RegistrarAsync(actorUserId, "estoque_item_removido", EntidadeItem, itemId);
        return new EstoqueResultado(EstoqueStatus.Ok);
    }

    /// <summary>
    /// Movimentacao + saldo numa unica transacao (no repositorio). Auditoria so com o id da movimentacao e, em detalhes,
    /// tipo e quantidade (numeros e enum, nunca texto livre).
    /// </summary>
    public async Task<MovimentacaoResultado> RegistrarMovimentacaoAsync(Guid obraId, Guid itemId, CreateMovimentacaoRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new MovimentacaoResultado(EstoqueStatus.AtorInexistente);
        }

        var tipo = request.Tipo!.Trim().ToLowerInvariant();
        var movimentacao = new EstoqueMovimentacao
        {
            Id = Guid.NewGuid(),
            ItemId = itemId,
            Tipo = tipo,
            Quantidade = request.Quantidade!.Value,
            Data = request.Data!.Value,
            CreatedAt = DateTime.UtcNow
        };

        var resultado = await _repository.RegistrarMovimentacaoAsync(obraId, movimentacao, ct);
        switch (resultado.Status)
        {
            case RegistroMovimentacaoStatus.ItemNaoEncontrado:
                return new MovimentacaoResultado(EstoqueStatus.NaoEncontrado);
            case RegistroMovimentacaoStatus.SaldoInsuficiente:
                return new MovimentacaoResultado(EstoqueStatus.SaldoInsuficiente);
            case RegistroMovimentacaoStatus.SaldoExcedeLimite:
                return new MovimentacaoResultado(EstoqueStatus.SaldoExcedeLimite);
        }

        await _auditoria.RegistrarAsync(
            actorUserId, "estoque_movimentacao_registrada", EntidadeMovimentacao, movimentacao.Id,
            System.Text.Json.JsonSerializer.Serialize(new
            {
                tipo,
                quantidade = movimentacao.Quantidade
            }));

        return new MovimentacaoResultado(
            EstoqueStatus.Ok,
            new RegistrarMovimentacaoResponse(ToResponse(movimentacao), resultado.QuantidadeAtual));
    }

    private static EstoqueItemResponse ToResponse(EstoqueItem i) =>
        new(i.Id, i.ObraId, i.Nome, i.Unidade, i.QuantidadeAtual, i.CreatedAt, i.UpdatedAt);

    private static EstoqueMovimentacaoResponse ToResponse(EstoqueMovimentacao m) =>
        new(m.Id, m.ItemId, m.Tipo == "entrada" ? "Entrada" : "Saida", m.Quantidade, m.Data, m.CreatedAt);
}
