namespace KhazObras.Application.Dtos.Estoque;

public enum EstoqueStatus
{
    Ok,
    /// <summary>Token valido de usuario que nao existe mais (o handler responde 401, sem gravar).</summary>
    AtorInexistente,
    /// <summary>Item inexistente ou de outra obra.</summary>
    NaoEncontrado,
    /// <summary>Remocao recusada: o item tem movimentacoes (409).</summary>
    TemMovimentacoes,
    /// <summary>Saida maior que o saldo (409). Nada e gravado.</summary>
    SaldoInsuficiente,
    /// <summary>Entrada levaria o saldo acima de 9.999.999.999,99 (409). Nada e gravado.</summary>
    SaldoExcedeLimite
}

/// <summary>Resultado de escrita em item; <c>Item</c> vem preenchido em criar e atualizar com sucesso.</summary>
public sealed record EstoqueResultado(EstoqueStatus Status, EstoqueItemResponse? Item = null);

/// <summary>Resultado do registro de movimentacao; <c>Dados</c> vem preenchido com sucesso.</summary>
public sealed record MovimentacaoResultado(EstoqueStatus Status, RegistrarMovimentacaoResponse? Dados = null);
