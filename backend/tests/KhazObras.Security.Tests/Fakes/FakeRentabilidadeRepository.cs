using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;

namespace KhazObras.Security.Tests.Fakes;

/// <summary>
/// Receita faturada e recebida em memoria. Espelha o SQL real: faturado = medicoes invoice_issued DA OBRA; recebido = pagamentos
/// dos contratos DA OBRA (JOIN contratos.obra_id), com a contagem de pagamentos.
/// </summary>
public sealed class FakeRentabilidadeRepository : IRentabilidadeRepository
{
    private readonly FakeMedicaoRepository _medicoes;
    private readonly FakeContratoRepository _contratos;

    public FakeRentabilidadeRepository(FakeMedicaoRepository medicoes, FakeContratoRepository contratos)
    {
        _medicoes = medicoes;
        _contratos = contratos;
    }

    public async Task<RentabilidadeReceitaDados> GetReceitaAsync(Guid obraId, CancellationToken cancellationToken = default)
    {
        var medicoes = await _medicoes.GetByObraIdAsync(obraId);
        var contratosDaObra = _contratos.Contratos.Where(c => c.ObraId == obraId).Select(c => c.Id).ToHashSet();
        var pagamentos = _contratos.Pagamentos.Where(p => contratosDaObra.Contains(p.ContratoId)).ToList();

        return new RentabilidadeReceitaDados
        {
            ValorFaturado = medicoes.Where(m => m.Status == MedicaoStatus.InvoiceIssued).Sum(m => m.ValorTotal),
            ValorRecebido = pagamentos.Sum(p => p.Valor),
            QuantidadePagamentos = pagamentos.Count
        };
    }
}
