namespace KhazObras.Application.Dtos.Pipelines;

/// <summary>Campos comuns do corpo de POST/PUT do pipeline, para o validator compartilhar as regras.</summary>
public interface IPipelineCampos
{
    string? NomeClientePotencial { get; }
    decimal? ValorEstimado { get; }
    decimal? Probabilidade { get; }
    string? EtapaFunil { get; }
}
