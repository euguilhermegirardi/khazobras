using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>Empresa em memoria: uma unica linha; o upsert cria na primeira escrita e atualiza nas seguintes.</summary>
public sealed class FakeEmpresaRepository : IEmpresaRepository
{
    public Empresa? Atual { get; private set; }

    /// <summary>Quantas vezes o upsert foi chamado (para provar que casos negados nao escrevem).</summary>
    public int Gravacoes { get; private set; }

    public Task<Empresa?> GetAsync(CancellationToken ct = default) => Task.FromResult(Atual);

    public Task<Empresa> UpsertAsync(Empresa empresa, CancellationToken ct = default)
    {
        Atual = empresa;
        Gravacoes++;
        return Task.FromResult(empresa);
    }
}
