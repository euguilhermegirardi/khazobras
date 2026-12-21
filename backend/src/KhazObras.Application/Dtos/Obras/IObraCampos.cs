namespace KhazObras.Application.Dtos.Obras;

/// <summary>Campos comuns do corpo de POST/PUT de obras, para o validator compartilhar as regras.</summary>
public interface IObraCampos
{
    string? Nome { get; }
    string? Endereco { get; }
    string? ClienteNome { get; }
    decimal ValorContratado { get; }
    DateOnly? DataInicio { get; }
    DateOnly? DataPrevisaoTermino { get; }
}
