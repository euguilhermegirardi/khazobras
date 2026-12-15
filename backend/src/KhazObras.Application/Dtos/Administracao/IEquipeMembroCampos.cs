namespace KhazObras.Application.Dtos.Administracao;

/// <summary>Campos comuns do corpo de POST/PUT de equipe, para o validator e o service compartilharem regras.</summary>
public interface IEquipeMembroCampos
{
    string? Nome { get; }
    string? Funcao { get; }
    string? Contato { get; }
    decimal? ValorDiaria { get; }
    string? Status { get; }
}
