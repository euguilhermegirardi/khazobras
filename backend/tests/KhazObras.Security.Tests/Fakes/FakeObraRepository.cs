using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

public sealed class FakeObraRepository : IObraRepository
{
    private readonly List<Obra> _obras = [];
    private readonly FakeUserObraRepository? _vinculos;

    public FakeObraRepository()
    {
    }

    /// <summary>Com os vinculos, <see cref="GetPagedByUserAsync"/> espelha o JOIN com user_obra do repositorio real.</summary>
    public FakeObraRepository(FakeUserObraRepository vinculos) => _vinculos = vinculos;

    public IReadOnlyList<Obra> Obras => _obras;

    /// <summary>Quantas gravacoes (criar/atualizar) chegaram ao repositorio.</summary>
    public int Gravacoes { get; private set; }

    /// <summary>Zera o contador depois do semeio do cenario (as obras iniciais entram por <see cref="CreateAsync"/>).</summary>
    public void ZerarGravacoes() => Gravacoes = 0;

    public Task<Obra> CreateAsync(Obra obra)
    {
        Gravacoes++;
        _obras.Add(obra);
        return Task.FromResult(obra);
    }

    public Task<Obra?> GetByIdAsync(Guid id)
    {
        var obra = _obras.FirstOrDefault(o => o.Id == id);
        return Task.FromResult(obra);
    }

    public Task<(IReadOnlyList<Obra> Items, int TotalItems)> GetPagedAsync(int pageIndex, int pageSize)
    {
        var totalItems = _obras.Count;
        // Espelha o ORDER BY do repositorio real (created_at DESC, id): ordem estavel com created_at igual.
        var items = _obras
            .OrderByDescending(o => o.CreatedAt)
            .ThenBy(o => o.Id)
            .Skip(pageIndex * pageSize)
            .Take(pageSize)
            .ToList()
            .AsReadOnly();

        return Task.FromResult<(IReadOnlyList<Obra> Items, int TotalItems)>((items, totalItems));
    }

    public async Task<(IReadOnlyList<Obra> Items, int TotalItems)> GetPagedByUserAsync(Guid userId, int pageIndex, int pageSize)
    {
        var visiveis = new List<Obra>();
        foreach (var obra in _obras.OrderByDescending(o => o.CreatedAt))
        {
            if (_vinculos is not null && await _vinculos.HasAccessAsync(userId, obra.Id))
            {
                visiveis.Add(obra);
            }
        }

        var items = visiveis.Skip(pageIndex * pageSize).Take(pageSize).ToList().AsReadOnly();
        return (items, visiveis.Count);
    }

    public Task<Obra?> UpdateAsync(Obra obra)
    {
        var indice = _obras.FindIndex(o => o.Id == obra.Id);
        if (indice < 0)
        {
            return Task.FromResult<Obra?>(null);
        }

        Gravacoes++;
        // Como o UPDATE ... RETURNING real: devolve uma linha NOVA e deixa intacto o objeto lido antes (o servico compara
        // "antes" e "depois" para auditar os campos alterados; mutar o mesmo objeto zeraria a diferenca).
        var existente = _obras[indice];
        var atualizada = new Obra
        {
            Id = existente.Id,
            Nome = obra.Nome,
            Endereco = obra.Endereco,
            ClienteNome = obra.ClienteNome,
            ValorContratado = obra.ValorContratado,
            DataInicio = obra.DataInicio,
            DataPrevisaoTermino = obra.DataPrevisaoTermino,
            Status = obra.Status,
            CreatedAt = existente.CreatedAt,
            UpdatedAt = obra.UpdatedAt
        };
        _obras[indice] = atualizada;
        return Task.FromResult<Obra?>(atualizada);
    }
}
