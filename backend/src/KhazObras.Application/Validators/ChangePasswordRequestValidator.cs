using FluentValidation;
using KhazObras.Application.Dtos.Users;

namespace KhazObras.Application.Validators;

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.SenhaAtual)
            .NotEmpty().WithMessage("Informe a senha atual.")
            .MaximumLength(SenhaRegras.Maxima).WithMessage($"A senha aceita no maximo {SenhaRegras.Maxima} caracteres.");

        // Mesma regra do CreateUserRequestValidator (SenhaRegras, inclusive o teto), sem duplicar.
        RuleFor(x => x.NovaSenha!).SenhaForte();

        RuleFor(x => x.NovaSenha)
            .Must((x, nova) => !string.Equals(nova, x.SenhaAtual, StringComparison.Ordinal))
            .When(x => !string.IsNullOrEmpty(x.NovaSenha) && !string.IsNullOrEmpty(x.SenhaAtual))
            .WithMessage("A nova senha deve ser diferente da senha atual.");
    }
}
