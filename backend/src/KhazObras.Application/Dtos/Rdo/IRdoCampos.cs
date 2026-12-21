namespace KhazObras.Application.Dtos.Rdo;

/// <summary>Campos comuns do corpo de POST/PUT do RDO, para o validator compartilhar as regras.</summary>
public interface IRdoCampos
{
    DateOnly? Data { get; }
    string? ClimaManha { get; }
    string? ClimaTarde { get; }
    string? CondicaoTrabalho { get; }
    List<RdoEquipeItemRequest?>? Equipe { get; }
    string? ServicosExecutados { get; }
    string? Ocorrencias { get; }
    string? Observacoes { get; }
}
