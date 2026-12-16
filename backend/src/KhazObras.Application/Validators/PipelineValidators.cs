using FluentValidation;
using KhazObras.Application.Dtos.Pipelines;
using KhazObras.Domain.Pipelines;

namespace KhazObras.Application.Validators;

/// <summary>
/// Regras do pipeline (schema 006) compartilhadas por POST e PUT: nome 1..150 (aparado, sem caracteres de controle);
/// valor estimado opcional, &gt;= 0, ate o limite de NUMERIC(14,2) e 2 casas; probabilidade opcional, 0 a 100 e 2 casas;
/// etapa obrigatoria e uma das etapas fixas do funil. Sem regra cruzada entre etapa e probabilidade (decisao: ficam livres).
/// </summary>
public abstract class PipelineValidatorBase<T> : AbstractValidator<T> where T : IPipelineCampos
{
    /// <summary>NUMERIC(14,2): 12 digitos inteiros e 2 decimais.</summary>
    public const decimal ValorMaximo = 999_999_999_999.99m;

    public const decimal ProbabilidadeMaxima = 100m;

    protected PipelineValidatorBase()
    {
        RuleFor(x => x.NomeClientePotencial)
            .NotEmpty().WithMessage("Informe o nome do cliente potencial.")
            .Must(n => n is null || n.Trim().Length <= 150).WithMessage("O nome aceita no maximo 150 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("O nome contem caracteres invalidos.");

        RuleFor(x => x.ValorEstimado)
            .Must(v => v is null || v >= 0).WithMessage("O valor estimado nao pode ser negativo.")
            .Must(v => v is null || v <= ValorMaximo).WithMessage("O valor estimado excede o limite permitido.")
            .Must(v => v is null || decimal.Round(v.Value, 2) == v).WithMessage("O valor estimado aceita no maximo 2 casas decimais.");

        RuleFor(x => x.Probabilidade)
            .Must(p => p is null || p >= 0).WithMessage("A probabilidade nao pode ser negativa.")
            .Must(p => p is null || p <= ProbabilidadeMaxima).WithMessage("A probabilidade deve ser no maximo 100.")
            .Must(p => p is null || decimal.Round(p.Value, 2) == p).WithMessage("A probabilidade aceita no maximo 2 casas decimais.");

        RuleFor(x => x.EtapaFunil)
            .NotEmpty().WithMessage("Informe a etapa do funil.")
            .Must(e => string.IsNullOrWhiteSpace(e) || PipelineEtapas.EhValida(e))
            .WithMessage("A etapa deve ser lead, contato, proposta, negociacao, ganho ou perdido.");
    }
}

public sealed class CreatePipelineRequestValidator : PipelineValidatorBase<CreatePipelineRequest>
{
}

public sealed class UpdatePipelineRequestValidator : PipelineValidatorBase<UpdatePipelineRequest>
{
}
