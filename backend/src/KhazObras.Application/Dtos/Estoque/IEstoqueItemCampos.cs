namespace KhazObras.Application.Dtos.Estoque;

/// <summary>Campos comuns do corpo de POST/PUT de itens de estoque, para o validator compartilhar as regras.</summary>
public interface IEstoqueItemCampos
{
    string? Nome { get; }
    string? Unidade { get; }
}
