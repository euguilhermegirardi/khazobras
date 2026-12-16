using FluentValidation;
using KhazObras.Application.Dtos.Prestadores;

namespace KhazObras.Application.Validators;

/// <summary>
/// Regras de prestadores (schema 006) compartilhadas por POST e PUT: nome 1..150, funcao ate 100, sem caracteres de
/// controle, valorContrato NUMERIC(14,2) &gt;= 0 com ate 2 casas.
/// </summary>
public abstract class PrestadorValidatorBase<T> : AbstractValidator<T> where T : IPrestadorCampos
{
    /// <summary>NUMERIC(14,2): 12 digitos inteiros e 2 decimais.</summary>
    public const decimal ValorMaximo = 999_999_999_999.99m;

    protected PrestadorValidatorBase()
    {
        RuleFor(x => x.Nome)
            .NotEmpty().WithMessage("Informe o nome do prestador.")
            .MaximumLength(150).WithMessage("O nome aceita no maximo 150 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("O nome contem caracteres invalidos.");

        RuleFor(x => x.Funcao)
            .MaximumLength(100).WithMessage("A funcao aceita no maximo 100 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("A funcao contem caracteres invalidos.");

        RuleFor(x => x.ValorContrato)
            .Must(v => v is null || v >= 0).WithMessage("O valor do contrato nao pode ser negativo.")
            .Must(v => v is null || v <= ValorMaximo).WithMessage("O valor do contrato excede o limite permitido.")
            .Must(v => v is null || decimal.Round(v.Value, 2) == v).WithMessage("O valor do contrato aceita no maximo 2 casas decimais.");
    }
}

public sealed class CreatePrestadorRequestValidator : PrestadorValidatorBase<CreatePrestadorRequest>
{
}

public sealed class UpdatePrestadorRequestValidator : PrestadorValidatorBase<UpdatePrestadorRequest>
{
}
