using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Fornecedores em memoria (sem banco). Reproduz o SQL real: ordenado por nome, busca literal sem diferenciar caixa
/// em nome/contato/documento (e por digitos do documento), ativo exato, categoria igual sem diferenciar caixa.
/// </summary>
public sealed class FakeFornecedorRepository : IFornecedorRepository
{
    private readonly List<Fornecedor> _fornecedores = [];

    public IReadOnlyList<Fornecedor> Fornecedores => _fornecedores;

    /// <summary>Quantas escritas (criar, atualizar, remover) chegaram ao repositorio.</summary>
    public int Gravacoes { get; private set; }

    /// <summary>Dado inicial do cenario: nao conta como gravacao feita pela API.</summary>
    public void Semear(Fornecedor fornecedor) => _fornecedores.Add(fornecedor);

    public Task<Fornecedor> CreateAsync(Fornecedor fornecedor, CancellationToken ct = default)
    {
        Gravacoes++;
        _fornecedores.Add(fornecedor);
        return Task.FromResult(fornecedor);
    }

    public Task<Fornecedor?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
        Task.FromResult(_fornecedores.FirstOrDefault(f => f.Id == id));

    public Task<IReadOnlyList<Fornecedor>> GetAllAsync(FornecedorFiltro filtro, CancellationToken ct = default)
    {
        var consulta = _fornecedores.AsEnumerable();

        if (!string.IsNullOrEmpty(filtro.Busca))
        {
            var digitos = new string(filtro.Busca.Where(char.IsAsciiDigit).ToArray());
            consulta = consulta.Where(f =>
                Contem(f.Nome, filtro.Busca) ||
                Contem(f.Contato, filtro.Busca) ||
                Contem(f.CnpjCpf, filtro.Busca) ||
                (digitos.Length > 0 && f.CnpjCpf is not null && Digitos(f.CnpjCpf).Contains(digitos, StringComparison.Ordinal)));
        }

        if (filtro.Ativo is not null)
        {
            consulta = consulta.Where(f => f.Ativo == filtro.Ativo);
        }

        if (!string.IsNullOrEmpty(filtro.Categoria))
        {
            consulta = consulta.Where(f => string.Equals(f.Categoria, filtro.Categoria, StringComparison.OrdinalIgnoreCase));
        }

        return Task.FromResult<IReadOnlyList<Fornecedor>>(
            consulta.OrderBy(f => f.Nome, StringComparer.Ordinal).ThenBy(f => f.Id).ToList());
    }

    public Task<bool> ExisteDocumentoAsync(string digitos, Guid? ignorarId, CancellationToken ct = default) =>
        Task.FromResult(_fornecedores.Any(f =>
            f.CnpjCpf is not null && Digitos(f.CnpjCpf) == digitos && (ignorarId is null || f.Id != ignorarId)));

    public Task<Fornecedor?> UpdateAsync(Fornecedor fornecedor, CancellationToken ct = default)
    {
        var existente = _fornecedores.FirstOrDefault(f => f.Id == fornecedor.Id);
        if (existente is null)
        {
            return Task.FromResult<Fornecedor?>(null);
        }

        Gravacoes++;
        existente.Nome = fornecedor.Nome;
        existente.CnpjCpf = fornecedor.CnpjCpf;
        existente.Contato = fornecedor.Contato;
        existente.Categoria = fornecedor.Categoria;
        existente.Ativo = fornecedor.Ativo;
        existente.UpdatedAt = fornecedor.UpdatedAt;
        return Task.FromResult<Fornecedor?>(existente);
    }

    public Task<bool> DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var removido = _fornecedores.RemoveAll(f => f.Id == id) > 0;
        if (removido)
        {
            Gravacoes++;
        }

        return Task.FromResult(removido);
    }

    private static bool Contem(string? texto, string busca) =>
        texto is not null && texto.Contains(busca, StringComparison.OrdinalIgnoreCase);

    private static string Digitos(string valor) => new(valor.Where(char.IsAsciiDigit).ToArray());
}
