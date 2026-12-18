namespace KhazObras.Application.Dtos.ProximasAcoes;

/// <summary>Campos comuns do corpo de POST/PUT de proximas acoes, para o validator compartilhar as regras.</summary>
public interface IProximaAcaoCampos
{
    string? Descricao { get; }
    string? Responsavel { get; }
    DateOnly? Prazo { get; }
    string? Status { get; }
}
