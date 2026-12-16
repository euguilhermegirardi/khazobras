namespace KhazObras.Application.Dtos.Prestadores;

/// <summary>Campos comuns do corpo de POST/PUT de prestadores, para o validator compartilhar as regras.</summary>
public interface IPrestadorCampos
{
    string? Nome { get; }
    string? Funcao { get; }
    decimal? ValorContrato { get; }
}
