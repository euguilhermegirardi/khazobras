using System.Text;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Relatorios;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Gerador de PDF falso: guarda o modelo recebido e devolve bytes que comecam com "%PDF-". Assim os testes HTTP nao dependem das
/// bibliotecas nativas do QuestPDF. Com <see cref="Portao"/> fechado, <see cref="Gerar"/> bloqueia ate o teste abri-lo (simula
/// uma geracao longa, para provar o limite de simultaneas e o timeout).
/// </summary>
public sealed class FakeRelatorioConsolidadoPdf : IRelatorioConsolidadoPdf
{
    private int _chamadas;
    private int _emAndamento;

    public RelatorioConsolidadoModelo? UltimoModelo { get; private set; }

    public int Chamadas => Volatile.Read(ref _chamadas);

    /// <summary>Geracoes que entraram em <see cref="Gerar"/> e ainda nao sairam.</summary>
    public int EmAndamento => Volatile.Read(ref _emAndamento);

    /// <summary>Se definido e fechado, a geracao espera.</summary>
    public ManualResetEventSlim? Portao { get; set; }

    public byte[] Gerar(RelatorioConsolidadoModelo modelo, CancellationToken cancellationToken = default)
    {
        Interlocked.Increment(ref _chamadas);
        Interlocked.Increment(ref _emAndamento);
        try
        {
            UltimoModelo = modelo;
            Portao?.Wait();
            return Encoding.ASCII.GetBytes("%PDF-1.7\n% pdf falso de teste\n%%EOF\n");
        }
        finally
        {
            Interlocked.Decrement(ref _emAndamento);
        }
    }
}
