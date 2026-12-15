using FluentValidation;

namespace KhazObras.Application.Validators;

/// <summary>Regra de senha forte unica do sistema (criar usuario e trocar a propria senha).</summary>
public static class SenhaRegras
{
    public static IRuleBuilderOptions<T, string> SenhaForte<T>(this IRuleBuilder<T, string> rule) => rule
        .NotEmpty()
        .MinimumLength(8).WithMessage("Senha deve ter no minimo 8 caracteres.")
        .Matches("[A-Z]").WithMessage("Senha deve conter ao menos uma letra maiuscula.")
        .Matches("[a-z]").WithMessage("Senha deve conter ao menos uma letra minuscula.")
        .Matches("[0-9]").WithMessage("Senha deve conter ao menos um numero.");
}
