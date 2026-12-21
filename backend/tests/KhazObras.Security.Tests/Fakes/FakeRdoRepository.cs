using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// RDO em memoria (sem banco). Reproduz o SQL real: todo acesso filtra por obra (inclusive atualizar e remover), a unicidade
/// (obra, data) lanca <see cref="RdoDataDuplicadaException"/> como o SQLSTATE 23505, a listagem ordena por data DESC e id, o periodo
/// e inclusivo e o nome do autor vem do mapa <see cref="Autores"/> (o LEFT JOIN users). O SQL real (JSONB, LIMIT/OFFSET) nao e
/// exercitado aqui: fica no backlog (teste com Postgres real).
/// </summary>
public sealed class FakeRdoRepository : IRdoRepository
{
    private readonly List<Rdo> _rdos = [];

    public IReadOnlyList<Rdo> Rdos => _rdos;

    /// <summary>Usuarios que existem (id para nome), o equivalente ao LEFT JOIN users.</summary>
    public Dictionary<Guid, string> Autores { get; } = new();

    /// <summary>Quantas escritas (criar, atualizar, remover) chegaram ao repositorio.</summary>
    public int Gravacoes { get; private set; }

    /// <summary>Quantas leituras chegaram ao repositorio (prova que um acesso negado nem chega nele).</summary>
    public int Leituras { get; private set; }

    /// <summary>
    /// Simula a corrida: a checagem previa de data diz "livre" mesmo havendo RDO no dia, e so a gravacao descobre a duplicata
    /// (como a violacao de UNIQUE do Postgres).
    /// </summary>
    public bool SimularCorrida { get; set; }

    /// <summary>Dado inicial do cenario: nao conta como gravacao feita pela API.</summary>
    public void Semear(Rdo rdo) => _rdos.Add(rdo);

    public Task<Rdo> CreateAsync(Rdo rdo, CancellationToken ct = default)
    {
        if (_rdos.Any(r => r.ObraId == rdo.ObraId && r.Data == rdo.Data))
        {
            throw new RdoDataDuplicadaException();
        }

        Gravacoes++;
        var copia = Copiar(rdo);
        _rdos.Add(copia);
        return Task.FromResult(ComAutor(copia));
    }

    public Task<Rdo?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        Leituras++;
        var rdo = _rdos.FirstOrDefault(r => r.Id == id && r.ObraId == obraId);
        return Task.FromResult(rdo is null ? null : ComAutor(rdo));
    }

    public Task<(IReadOnlyList<Rdo> Items, int TotalItems)> GetPagedAsync(
        Guid obraId, DateOnly? dataInicio, DateOnly? dataFim, int pageIndex, int pageSize, CancellationToken ct = default)
    {
        Leituras++;

        var filtrados = _rdos
            .Where(r => r.ObraId == obraId)
            .Where(r => dataInicio is null || r.Data >= dataInicio)
            .Where(r => dataFim is null || r.Data <= dataFim)
            .OrderByDescending(r => r.Data)
            .ThenBy(r => r.Id)
            .ToList();

        var pagina = filtrados.Skip(pageIndex * pageSize).Take(pageSize).Select(ComAutor).ToList();
        return Task.FromResult<(IReadOnlyList<Rdo>, int)>((pagina, filtrados.Count));
    }

    public Task<bool> ExisteDataAsync(Guid obraId, DateOnly data, Guid? ignorarId, CancellationToken ct = default)
    {
        Leituras++;
        if (SimularCorrida)
        {
            return Task.FromResult(false);
        }

        return Task.FromResult(_rdos.Any(r => r.ObraId == obraId && r.Data == data && (ignorarId is null || r.Id != ignorarId)));
    }

    public Task<Rdo?> UpdateAsync(Rdo rdo, CancellationToken ct = default)
    {
        var existente = _rdos.FirstOrDefault(r => r.Id == rdo.Id && r.ObraId == rdo.ObraId);
        if (existente is null)
        {
            return Task.FromResult<Rdo?>(null);
        }

        if (_rdos.Any(r => r.ObraId == rdo.ObraId && r.Data == rdo.Data && r.Id != rdo.Id))
        {
            throw new RdoDataDuplicadaException();
        }

        Gravacoes++;
        existente.Data = rdo.Data;
        existente.ClimaManha = rdo.ClimaManha;
        existente.ClimaTarde = rdo.ClimaTarde;
        existente.CondicaoTrabalho = rdo.CondicaoTrabalho;
        existente.Equipe = [.. rdo.Equipe];
        existente.ServicosExecutados = rdo.ServicosExecutados;
        existente.Ocorrencias = rdo.Ocorrencias;
        existente.Observacoes = rdo.Observacoes;
        existente.UpdatedAt = rdo.UpdatedAt;
        return Task.FromResult<Rdo?>(ComAutor(existente));
    }

    public Task<bool> DeleteAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        var existente = _rdos.FirstOrDefault(r => r.Id == id && r.ObraId == obraId);
        if (existente is null)
        {
            return Task.FromResult(false);
        }

        Gravacoes++;
        _rdos.Remove(existente);
        return Task.FromResult(true);
    }

    private Rdo ComAutor(Rdo rdo)
    {
        var copia = Copiar(rdo);
        copia.CriadoPorNome = rdo.CreatedByUserId is { } autor && Autores.TryGetValue(autor, out var nome) ? nome : null;
        return copia;
    }

    private static Rdo Copiar(Rdo r) => new()
    {
        Id = r.Id,
        ObraId = r.ObraId,
        Data = r.Data,
        ClimaManha = r.ClimaManha,
        ClimaTarde = r.ClimaTarde,
        CondicaoTrabalho = r.CondicaoTrabalho,
        Equipe = [.. r.Equipe],
        ServicosExecutados = r.ServicosExecutados,
        Ocorrencias = r.Ocorrencias,
        Observacoes = r.Observacoes,
        CreatedByUserId = r.CreatedByUserId,
        CriadoPorNome = r.CriadoPorNome,
        CreatedAt = r.CreatedAt,
        UpdatedAt = r.UpdatedAt
    };
}
