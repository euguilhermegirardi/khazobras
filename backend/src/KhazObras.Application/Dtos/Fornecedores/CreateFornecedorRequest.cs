namespace KhazObras.Application.Dtos.Fornecedores;

/// <summary>
/// Corpo do POST /fornecedores. So <c>Nome</c> e obrigatorio. <c>Ativo</c> e opcional (padrao <c>true</c>).
/// <c>CnpjCpf</c>: 11 ou 14 digitos, com ou sem pontuacao (guardado como digitado).
/// </summary>
public sealed record CreateFornecedorRequest(
    string? Nome,
    string? CnpjCpf,
    string? Contato,
    string? Categoria,
    bool? Ativo) : IFornecedorCampos;
