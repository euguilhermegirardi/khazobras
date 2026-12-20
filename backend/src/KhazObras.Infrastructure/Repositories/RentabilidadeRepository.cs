using Dapper;
using KhazObras.Application.Abstractions;
using KhazObras.Domain.Entities;
using KhazObras.Infrastructure.Persistence;

namespace KhazObras.Infrastructure.Repositories;

/// <summary>
/// Receita faturada e recebida da obra para a rentabilidade (so Admin/Master; nenhuma rota de cliente usa este
/// repositorio). Somente leitura; as duas consultas ficam presas a obra (medicoes.obra_id / contratos.obra_id).
/// </summary>
public sealed class RentabilidadeRepository : IRentabilidadeRepository
{
    private const string Sql = @"
        SELECT COALESCE(SUM(valor_total), 0)
        FROM medicoes
        WHERE obra_id = @ObraId
          AND status = 'invoice_issued'::medicao_status;

        SELECT COALESCE(SUM(p.valor), 0) AS ValorRecebido, COUNT(p.id)::int AS QuantidadePagamentos
        FROM pagamentos p
        JOIN contratos c ON c.id = p.contrato_id
        WHERE c.obra_id = @ObraId;";

    private readonly IDbConnectionFactory _connectionFactory;

    public RentabilidadeRepository(IDbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    public async Task<RentabilidadeReceitaDados> GetReceitaAsync(Guid obraId, CancellationToken cancellationToken = default)
    {
        using var connection = _connectionFactory.CreateConnection();

        var command = new CommandDefinition(Sql, new { ObraId = obraId }, cancellationToken: cancellationToken);
        using var grid = await connection.QueryMultipleAsync(command);

        var faturado = await grid.ReadSingleAsync<decimal>();
        var recebido = await grid.ReadSingleAsync<RecebidoRow>();

        return new RentabilidadeReceitaDados
        {
            ValorFaturado = faturado,
            ValorRecebido = recebido.ValorRecebido,
            QuantidadePagamentos = recebido.QuantidadePagamentos
        };
    }

    private sealed class RecebidoRow
    {
        public decimal ValorRecebido { get; set; }
        public int QuantidadePagamentos { get; set; }
    }
}
