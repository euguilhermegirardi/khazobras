using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Prestadores em memoria (sem banco). Reproduz o SQL real: todo acesso a registro filtra por obra, lista ordenada por
/// nome, busca literal sem diferenciar caixa em nome/funcao.
/// </summary>
public sealed class FakePrestadorRepository : IPrestadorRepository
{
    private readonly List<Prestador> _prestadores = [];

    public IReadOnlyList<Prestador> Prestadores => _prestadores;

    /// <summary>Quantas escritas (criar, atualizar, remover) chegaram ao repositorio.</summary>
    public int Gravacoes { get; private set; }

    /// <summary>Dado inicial do cenario: nao conta como gravacao feita pela API.</summary>
    public void Semear(Prestador prestador) => _prestadores.Add(prestador);

    public Task<Prestador> CreateAsync(Prestador prestador, CancellationToken ct = default)
    {
        Gravacoes++;
        _prestadores.Add(prestador);
        return Task.FromResult(prestador);
    }

    public Task<Prestador?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default) =>
        Task.FromResult(_prestadores.FirstOrDefault(p => p.Id == id && p.ObraId == obraId));

    public Task<IReadOnlyList<Prestador>> GetByObraIdAsync(Guid obraId, string? busca, CancellationToken ct = default)
    {
        var consulta = _prestadores.Where(p => p.ObraId == obraId);

        if (!string.IsNullOrEmpty(busca))
        {
            consulta = consulta.Where(p => Contem(p.Nome, busca) || Contem(p.Funcao, busca));
        }

        return Task.FromResult<IReadOnlyList<Prestador>>(
            consulta.OrderBy(p => p.Nome, StringComparer.Ordinal).ThenBy(p => p.Id).ToList());
    }

    public Task<Prestador?> UpdateAsync(Prestador prestador, CancellationToken ct = default)
    {
        var existente = _prestadores.FirstOrDefault(p => p.Id == prestador.Id && p.ObraId == prestador.ObraId);
        if (existente is null)
        {
            return Task.FromResult<Prestador?>(null);
        }

        Gravacoes++;
        existente.Nome = prestador.Nome;
        existente.Funcao = prestador.Funcao;
        existente.ValorContrato = prestador.ValorContrato;
        existente.UpdatedAt = prestador.UpdatedAt;
        return Task.FromResult<Prestador?>(existente);
    }

    public Task<bool> DeleteAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        var removido = _prestadores.RemoveAll(p => p.Id == id && p.ObraId == obraId) > 0;
        if (removido)
        {
            Gravacoes++;
        }

        return Task.FromResult(removido);
    }

    private static bool Contem(string? texto, string busca) =>
        texto is not null && texto.Contains(busca, StringComparison.OrdinalIgnoreCase);
}
