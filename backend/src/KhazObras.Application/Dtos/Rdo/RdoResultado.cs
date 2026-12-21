namespace KhazObras.Application.Dtos.Rdo;

public enum RdoResultadoStatus
{
    Ok,
    /// <summary>Token valido de usuario que nao existe mais (o handler responde 401, sem gravar).</summary>
    AtorInexistente,
    /// <summary>RDO inexistente ou de outra obra.</summary>
    NaoEncontrado,
    /// <summary>Ja existe RDO desta obra nesta data (o handler responde 409).</summary>
    DataDuplicada
}

/// <summary>Resultado de escrita; <c>Item</c> vem preenchido em criar e atualizar com sucesso.</summary>
public sealed record RdoResultado(RdoResultadoStatus Status, RdoResponse? Item = null);
