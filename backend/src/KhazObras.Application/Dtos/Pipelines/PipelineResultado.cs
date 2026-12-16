namespace KhazObras.Application.Dtos.Pipelines;

public enum PipelineStatus
{
    Ok,
    /// <summary>Token valido de usuario que nao existe mais (o handler responde 401, sem gravar).</summary>
    AtorInexistente,
    NaoEncontrado
}

/// <summary>Resultado de escrita; <c>Pipeline</c> vem preenchido em criar e atualizar com sucesso.</summary>
public sealed record PipelineResultado(PipelineStatus Status, PipelineResponse? Pipeline = null);
