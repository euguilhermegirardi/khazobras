namespace KhazObras.Domain.Entities;

/// <summary>
/// Acao a fazer numa obra (tabela proximas_acoes, schema 011). <c>Status</c> guarda o valor do banco em snake_case:
/// <c>pendente</c>, <c>em_andamento</c> ou <c>concluida</c> (sem maquina de estados: qualquer status pode virar outro).
/// "Atrasada" nao e persistida.
/// </summary>
public sealed class ProximaAcao
{
    public const string Pendente = "pendente";
    public const string EmAndamento = "em_andamento";
    public const string Concluida = "concluida";

    public Guid Id { get; set; }
    public Guid ObraId { get; set; }
    public string Descricao { get; set; } = string.Empty;
    public string? Responsavel { get; set; }
    public DateOnly? Prazo { get; set; }
    public string Status { get; set; } = Pendente;
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
