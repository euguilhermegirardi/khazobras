namespace KhazObras.Application.Dtos.Administracao;

/// <summary>Corpo do PUT /empresa (substitui todos os campos; omitido ou vazio = sem valor). Nome e obrigatorio.</summary>
public sealed record SaveEmpresaRequest(
    string? Nome,
    string? CnpjCpf,
    string? EngenheiroResponsavel,
    string? Crea,
    string? Telefone,
    string? Email,
    string? Endereco);
