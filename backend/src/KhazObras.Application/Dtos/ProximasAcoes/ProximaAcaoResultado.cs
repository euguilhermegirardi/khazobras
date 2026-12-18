namespace KhazObras.Application.Dtos.ProximasAcoes;

public enum ProximaAcaoStatus
{
    Ok,
    /// <summary>Token valido de usuario que nao existe mais (o handler responde 401, sem gravar).</summary>
    AtorInexistente,
    /// <summary>Acao inexistente ou de outra obra.</summary>
    NaoEncontrado
}

/// <summary>Resultado de escrita; <c>Item</c> vem preenchido em criar e atualizar com sucesso.</summary>
public sealed record ProximaAcaoResultado(ProximaAcaoStatus Status, ProximaAcaoResponse? Item = null);
