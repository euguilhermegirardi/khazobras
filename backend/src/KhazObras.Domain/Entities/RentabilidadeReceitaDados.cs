namespace KhazObras.Domain.Entities;

/// <summary>
/// Receita efetivamente faturada e recebida de UMA obra, ja agregada no SQL. Complementa o <see cref="DashboardAdminDados"/>
/// (custo e medido) na rentabilidade. Faz parte de respostas so de Admin/Master.
/// </summary>
public sealed class RentabilidadeReceitaDados
{
    /// <summary>Soma das medicoes com NF emitida (invoice_issued). 0 se nao houver.</summary>
    public decimal ValorFaturado { get; set; }

    /// <summary>Soma dos pagamentos dos contratos da obra (tabela pagamentos: so existem pagamentos ja recebidos).</summary>
    public decimal ValorRecebido { get; set; }

    /// <summary>Quantidade de pagamentos registrados; 0 = nao ha conceito de "recebido" ainda (a resposta devolve null).</summary>
    public int QuantidadePagamentos { get; set; }
}
