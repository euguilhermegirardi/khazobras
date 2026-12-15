using FluentValidation;
using KhazObras.Application.Dtos.Administracao;

namespace KhazObras.Application.Validators;

/// <summary>
/// Regras de equipe_membros (schema 009) compartilhadas por POST e PUT: nome 1..150, funcao ate 100,
/// contato ate 150, valor_diaria NUMERIC(12,2) &gt;= 0 com ate 2 casas, status ativo/inativo (quando informado).
/// </summary>
public abstract class EquipeMembroValidatorBase<T> : AbstractValidator<T> where T : IEquipeMembroCampos
{
    public const decimal ValorMaximo = 9_999_999_999.99m;

    protected EquipeMembroValidatorBase()
    {
        RuleFor(x => x.Nome)
            .NotEmpty().WithMessage("Informe o nome do colaborador.")
            .MaximumLength(150).WithMessage("O nome aceita no maximo 150 caracteres.")
            .Must(SemControle).WithMessage("O nome contem caracteres invalidos.");

        RuleFor(x => x.Funcao)
            .MaximumLength(100).WithMessage("A funcao aceita no maximo 100 caracteres.")
            .Must(SemControle).WithMessage("A funcao contem caracteres invalidos.");

        RuleFor(x => x.Contato)
            .MaximumLength(150).WithMessage("O contato aceita no maximo 150 caracteres.")
            .Must(SemControle).WithMessage("O contato contem caracteres invalidos.");

        RuleFor(x => x.ValorDiaria)
            .Must(v => v is null || v >= 0).WithMessage("O valor da diaria nao pode ser negativo.")
            .Must(v => v is null || v <= ValorMaximo).WithMessage("O valor da diaria excede o limite permitido.")
            .Must(v => v is null || decimal.Round(v.Value, 2) == v).WithMessage("O valor da diaria aceita no maximo 2 casas decimais.");

        RuleFor(x => x.Status)
            .Must(StatusValido).WithMessage("Status deve ser ativo ou inativo.")
            .When(x => x.Status is not null);
    }

    /// <summary>Status valido em snake_case, sem diferenciar caixa.</summary>
    public static bool StatusValido(string? status) =>
        string.Equals(status, "ativo", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(status, "inativo", StringComparison.OrdinalIgnoreCase);

    private static bool SemControle(string? valor) => valor is null || !valor.Any(char.IsControl);
}

public sealed class CreateEquipeMembroRequestValidator : EquipeMembroValidatorBase<CreateEquipeMembroRequest>
{
}

public sealed class UpdateEquipeMembroRequestValidator : EquipeMembroValidatorBase<UpdateEquipeMembroRequest>
{
    public UpdateEquipeMembroRequestValidator()
    {
        // No PUT o status e obrigatorio (substituicao completa).
        RuleFor(x => x.Status).NotEmpty().WithMessage("Informe o status (ativo ou inativo).");
    }
}
