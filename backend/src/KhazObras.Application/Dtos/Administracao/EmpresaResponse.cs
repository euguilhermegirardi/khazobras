namespace KhazObras.Application.Dtos.Administracao;

/// <summary>
/// Dados da empresa. Empresa ainda nao cadastrada: <c>Nome</c> vazio, demais campos <c>null</c> e
/// <c>UpdatedAt</c> <c>null</c> (o front usa isso para saber que falta preencher).
/// </summary>
public sealed record EmpresaResponse(
    string Nome,
    string? CnpjCpf,
    string? EngenheiroResponsavel,
    string? Crea,
    string? Telefone,
    string? Email,
    string? Endereco,
    DateTime? UpdatedAt);
