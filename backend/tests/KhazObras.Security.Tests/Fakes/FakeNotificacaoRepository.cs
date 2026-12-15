using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Notificacoes;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Notificacoes em memoria. O destinatario e calculado como o SQL real: usuario vinculado a obra, role Client e ativo
/// (usa os fakes de usuario e de vinculo). O SQL de verdade nao e exercitado aqui.
/// </summary>
public sealed class FakeNotificacaoRepository : INotificacaoRepository
{
    private readonly List<Notificacao> _notificacoes = [];
    private readonly FakeUserRepository _usuarios;
    private readonly FakeUserObraRepository _vinculos;

    public FakeNotificacaoRepository(FakeUserRepository usuarios, FakeUserObraRepository vinculos)
    {
        _usuarios = usuarios;
        _vinculos = vinculos;
    }

    public IReadOnlyList<Notificacao> Notificacoes => _notificacoes;

    /// <summary>Quantas chamadas de CreateManyAsync aconteceram (prova de que o lote usa um unico comando).</summary>
    public int ChamadasCreateMany { get; private set; }

    public Task<Notificacao> CreateAsync(Notificacao notificacao)
    {
        _notificacoes.Add(notificacao);
        return Task.FromResult(notificacao);
    }

    public Task CreateManyAsync(IReadOnlyList<Notificacao> notificacoes)
    {
        ChamadasCreateMany++;
        _notificacoes.AddRange(notificacoes);
        return Task.CompletedTask;
    }

    public async Task<IReadOnlyList<DestinatarioResponse>> GetDestinatariosDaObraAsync(Guid obraId)
    {
        var resultado = new List<DestinatarioResponse>();
        foreach (var userId in _vinculos.UsuariosDaObra(obraId))
        {
            var user = await _usuarios.GetByIdAsync(userId);
            if (user is not null && user.Role == UserRole.Client && user.IsActive)
            {
                resultado.Add(new DestinatarioResponse(user.Id, user.Name));
            }
        }

        return resultado.OrderBy(d => d.Nome).ThenBy(d => d.Id).ToList();
    }

    public Task<IReadOnlyList<Notificacao>> GetByUserIdAsync(Guid userId)
    {
        var lista = _notificacoes
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.EnviadoAt)
            .ToList();

        return Task.FromResult<IReadOnlyList<Notificacao>>(lista);
    }

    public Task MarkAsReadAsync(Guid id, Guid userId, DateTime lidaAt)
    {
        var notificacao = _notificacoes.FirstOrDefault(n => n.Id == id && n.UserId == userId);
        if (notificacao is not null)
        {
            notificacao.LidaAt = lidaAt;
        }

        return Task.CompletedTask;
    }

    public Task<Notificacao?> GetByIdAsync(Guid id) =>
        Task.FromResult(_notificacoes.FirstOrDefault(n => n.Id == id));
}
