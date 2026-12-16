namespace KhazObras.Application.Dtos.Prestadores;

public enum PrestadorStatus
{
    Ok,
    /// <summary>Token valido de usuario que nao existe mais (o handler responde 401, sem gravar).</summary>
    AtorInexistente,
    /// <summary>Prestador inexistente ou de outra obra.</summary>
    NaoEncontrado
}

/// <summary>Resultado de escrita; <c>Prestador</c> vem preenchido em criar e atualizar com sucesso.</summary>
public sealed record PrestadorResultado(PrestadorStatus Status, PrestadorResponse? Prestador = null);
