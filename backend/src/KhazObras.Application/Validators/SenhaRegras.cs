using FluentValidation;

namespace KhazObras.Application.Validators;

/// <summary>Regra de senha forte unica do sistema (criar usuario e trocar a propria senha).</summary>
public static class SenhaRegras
{
    // Limite so para nao rodar o hasher (custoso) sobre um corpo gigante; bem acima de qualquer senha real.
    // Unico para criar usuario e trocar a propria senha.
    public const int Maxima = 256;

    public static IRuleBuilderOptions<T, string> SenhaForte<T>(this IRuleBuilder<T, string> rule) => rule
        .NotEmpty()
        .MaximumLength(Maxima).WithMessage($"A senha aceita no maximo {Maxima} caracteres.")
        .MinimumLength(8).WithMessage("Senha deve ter no minimo 8 caracteres.")
        .Matches("[A-Z]").WithMessage("Senha deve conter ao menos uma letra maiuscula.")
        .Matches("[a-z]").WithMessage("Senha deve conter ao menos uma letra minuscula.")
        .Matches("[0-9]").WithMessage("Senha deve conter ao menos um numero.");
}
