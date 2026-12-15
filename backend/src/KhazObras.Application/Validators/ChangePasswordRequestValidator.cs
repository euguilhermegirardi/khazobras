using FluentValidation;
using KhazObras.Application.Dtos.Users;

namespace KhazObras.Application.Validators;

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    // Limite so para nao rodar o hasher (custoso) sobre um corpo gigante; bem acima de qualquer senha real.
    private const int SenhaMaxima = 256;

    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.SenhaAtual)
            .NotEmpty().WithMessage("Informe a senha atual.")
            .MaximumLength(SenhaMaxima).WithMessage($"A senha aceita no maximo {SenhaMaxima} caracteres.");

        // Mesma regra do CreateUserRequestValidator (SenhaRegras), sem duplicar.
        RuleFor(x => x.NovaSenha!)
            .SenhaForte()
            .MaximumLength(SenhaMaxima).WithMessage($"A senha aceita no maximo {SenhaMaxima} caracteres.");

        RuleFor(x => x.NovaSenha)
            .Must((x, nova) => !string.Equals(nova, x.SenhaAtual, StringComparison.Ordinal))
            .When(x => !string.IsNullOrEmpty(x.NovaSenha) && !string.IsNullOrEmpty(x.SenhaAtual))
            .WithMessage("A nova senha deve ser diferente da senha atual.");
    }
}
