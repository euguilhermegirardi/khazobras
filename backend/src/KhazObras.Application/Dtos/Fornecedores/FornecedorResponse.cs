namespace KhazObras.Application.Dtos.Fornecedores;

/// <summary>Fornecedor (so Admin/Master). Sem custo nem margem; <c>CnpjCpf</c> como foi digitado.</summary>
public sealed record FornecedorResponse(
    Guid Id,
    string Nome,
    string? CnpjCpf,
    string? Contato,
    string? Categoria,
    bool Ativo,
    DateTime CreatedAt,
    DateTime UpdatedAt);
