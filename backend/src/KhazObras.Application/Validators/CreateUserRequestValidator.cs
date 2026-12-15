using FluentValidation;
using KhazObras.Application.Dtos.Users;

namespace KhazObras.Application.Validators;

public sealed class CreateUserRequestValidator : AbstractValidator<CreateUserRequest>
{
    public CreateUserRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(150);

        RuleFor(x => x.Email)
            .NotEmpty()
            .EmailAddress().WithMessage("E-mail invalido.")
            .MaximumLength(255);

        RuleFor(x => x.Password).SenhaForte();

        RuleFor(x => x.Role)
            .Must(r =>
                string.Equals(r, "master", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(r, "admin", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(r, "client", StringComparison.OrdinalIgnoreCase))
            .WithMessage("Role deve ser master, admin ou client.");
    }
}