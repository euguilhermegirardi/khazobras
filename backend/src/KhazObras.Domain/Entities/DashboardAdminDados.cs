using KhazObras.Domain.Enums;

namespace KhazObras.Domain.Entities;

/// <summary>Soma dos lancamentos do financeiro (custo real) de UM mes de competencia (sempre o dia 1).</summary>
public sealed class CustoMes
{
    public DateOnly Competencia { get; set; }
    public decimal Valor { get; set; }
}

/// <summary>Soma dos lancamentos do financeiro (custo real) de uma categoria.</summary>
public sealed class CustoCategoria
{
    public ItemTipo Categoria { get; set; }
    public decimal Valor { get; set; }
}

/// <summary>
/// Dados brutos do dashboard ADMIN de uma obra, lidos numa unica ida ao banco e presos a obra. Contem custo real
/// (lancamentos do financeiro): so pode alimentar respostas de Admin/Master, nunca uma rota de cliente.
/// </summary>
public sealed class DashboardAdminDados
{
    public Obra Obra { get; set; } = new();
    public IReadOnlyList<Etapa> Etapas { get; set; } = [];
    public IReadOnlyList<CustoCategoria> CustoPorCategoria { get; set; } = [];
    public IReadOnlyList<CustoMes> CustoPorMes { get; set; } = [];
    /// <summary>Medicoes approved + invoice_issued por mes de competencia (o mesmo criterio do dashboard do cliente).</summary>
    public IReadOnlyList<MedidoMes> MedidoPorMes { get; set; } = [];
}

/// <summary>Totais por obra para o comparativo (uma linha por obra, ja agregados no SQL).</summary>
public sealed class ComparativoObraDados
{
    public Obra Obra { get; set; } = new();
    public IReadOnlyList<Etapa> Etapas { get; set; } = [];
    public decimal CustoReal { get; set; }
    public decimal ValorMedido { get; set; }
}

/// <summary>Resultado do comparativo: ate o limite de obras, ordenadas por nome; Truncado = havia mais obras que o limite.</summary>
public sealed class ComparativoDados
{
    public IReadOnlyList<ComparativoObraDados> Obras { get; set; } = [];
    public bool Truncado { get; set; }
}
