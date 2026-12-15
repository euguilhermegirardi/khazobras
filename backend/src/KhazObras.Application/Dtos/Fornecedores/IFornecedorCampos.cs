namespace KhazObras.Application.Dtos.Fornecedores;

/// <summary>Campos comuns do corpo de POST/PUT de fornecedores, para o validator compartilhar as regras.</summary>
public interface IFornecedorCampos
{
    string? Nome { get; }
    string? CnpjCpf { get; }
    string? Contato { get; }
    string? Categoria { get; }
    bool? Ativo { get; }
}
