using KhazObras.Application.Abstractions;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Armazenamento falso que REGISTRA o que foi baixado (e em que ordem). Chave em <see cref="Falhas"/> lanca ao baixar (R2 fora do ar);
/// chave em <see cref="Conteudos"/> devolve esses bytes; as demais devolvem <see cref="Padrao"/>. Upload e exclusao so contam:
/// o PDF consolidado nunca deve gravar nada no R2.
/// </summary>
public sealed class FakeStorageGravador : IStorageService
{
    private readonly object _trava = new();
    private readonly List<string> _baixados = [];
    private int _uploads;
    private int _exclusoes;

    public Dictionary<string, byte[]> Conteudos { get; } = new();

    public HashSet<string> Falhas { get; } = new();

    // PNG 100x100 (so cabecalho): passa pelo limite de dimensoes do PDF consolidado.
    public byte[] Padrao { get; set; } = ImagensDeTeste.Png(100, 100, 64);

    public IReadOnlyList<string> Baixados
    {
        get
        {
            lock (_trava)
            {
                return _baixados.ToList();
            }
        }
    }

    public int Uploads => Volatile.Read(ref _uploads);

    public int Exclusoes => Volatile.Read(ref _exclusoes);

    public Task<string> UploadAsync(string key, Stream content, string contentType)
    {
        Interlocked.Increment(ref _uploads);
        return Task.FromResult(key);
    }

    public Task<Stream> DownloadAsync(string key)
    {
        lock (_trava)
        {
            _baixados.Add(key);
        }

        if (Falhas.Contains(key))
        {
            throw new InvalidOperationException("r2 indisponivel (simulado)");
        }

        var bytes = Conteudos.TryGetValue(key, out var conteudo) ? conteudo : Padrao;
        return Task.FromResult<Stream>(new MemoryStream(bytes, writable: false));
    }

    public Task DeleteAsync(string key)
    {
        Interlocked.Increment(ref _exclusoes);
        return Task.CompletedTask;
    }
}
