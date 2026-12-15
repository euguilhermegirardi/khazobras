namespace KhazObras.Application.Dtos.Fornecedores;

public enum FornecedorStatus
{
    Ok,
    /// <summary>Token valido de usuario que nao existe mais (o handler responde 401, sem gravar).</summary>
    AtorInexistente,
    NaoEncontrado,
    /// <summary>Outro fornecedor ja tem o mesmo CNPJ/CPF (so digitos).</summary>
    DocumentoDuplicado
}

/// <summary>Resultado de escrita; <c>Fornecedor</c> vem preenchido em criar e atualizar com sucesso.</summary>
public sealed record FornecedorResultado(FornecedorStatus Status, FornecedorResponse? Fornecedor = null);
