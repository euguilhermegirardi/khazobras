namespace KhazObras.Application.Dtos.Fornecedores;

/// <summary>
/// Corpo do PUT /fornecedores/{id} (substitui todos os campos; omitido = sem valor). <c>Nome</c> e <c>Ativo</c>
/// sao obrigatorios.
/// </summary>
public sealed record UpdateFornecedorRequest(
    string? Nome,
    string? CnpjCpf,
    string? Contato,
    string? Categoria,
    bool? Ativo) : IFornecedorCampos;
