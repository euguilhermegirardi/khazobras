using FluentValidation;
using KhazObras.Application.Dtos.Obras;
using KhazObras.Application.Services;

namespace KhazObras.Application.Validators;

/// <summary>
/// Regras de obras (schema 002) compartilhadas por POST e PUT: nome 1..150, endereco ate 255, valor &gt; 0 e dentro de
/// NUMERIC(14,2) (ate 12 inteiros e 2 decimais), termino nao anterior ao inicio, sem caracteres de controle (um NUL derrubaria o Postgres).
/// Cliente (schema 013): opcional, ate 150 depois de aparar, sem controle nem bidi.
/// </summary>
public abstract class ObraValidatorBase<T> : AbstractValidator<T> where T : IObraCampos
{
    protected ObraValidatorBase()
    {
        RuleFor(x => x.Nome)
            .NotEmpty().WithMessage("Informe o nome da obra.")
            .MaximumLength(150).WithMessage("O nome aceita no maximo 150 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("O nome contem caracteres invalidos.");

        RuleFor(x => x.Endereco)
            .MaximumLength(255).WithMessage("O endereco aceita no maximo 255 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("O endereco contem caracteres invalidos.");

        // Cliente/contratante: texto livre e opcional, so informativo (nao concede acesso). O limite vale DEPOIS de aparar, porque
        // o servico apara e transforma vazio em null; controle e bidi sao checados no valor cru (um "\n" nao pode virar "vazio").
        RuleFor(x => x.ClienteNome)
            .Must(c => c is null || c.Trim().Length <= 150).WithMessage("O cliente aceita no maximo 150 caracteres.")
            .Must(DocumentoRegras.SemControleNemBidi).WithMessage("O cliente contem caracteres invalidos.");

        RuleFor(x => x.ValorContratado)
            .GreaterThan(0).WithMessage("O valor contratado deve ser maior que zero.")
            .PrecisionScale(14, 2, true).WithMessage("O valor contratado aceita ate 12 digitos inteiros e 2 casas decimais.");

        RuleFor(x => x.DataPrevisaoTermino)
            .Must((x, termino) => termino!.Value >= x.DataInicio!.Value)
            .When(x => x.DataInicio.HasValue && x.DataPrevisaoTermino.HasValue)
            .WithMessage("DataPrevisaoTermino nao pode ser anterior a DataInicio.");
    }
}

public sealed class CreateObraRequestValidator : ObraValidatorBase<CreateObraRequest>
{
}

public sealed class UpdateObraRequestValidator : ObraValidatorBase<UpdateObraRequest>
{
    public UpdateObraRequestValidator()
    {
        // No PUT o status e obrigatorio (substituicao completa) e so aceita os valores do enum obra_status.
        // Duas regras separadas: um .When() no fim de uma cadeia vale para TODAS as regras dela e desligaria o NotEmpty.
        RuleFor(x => x.Status)
            .NotEmpty().WithMessage("Informe o status da obra.");

        RuleFor(x => x.Status)
            .Must(s => ObraService.TryParseStatus(s, out _))
            .When(x => !string.IsNullOrEmpty(x.Status))
            .WithMessage("O status deve ser em_andamento, concluida ou pausada.");
    }
}
