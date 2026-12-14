using FluentValidation;
using KhazObras.Application.Dtos.Users;

namespace KhazObras.Application.Validators;

public sealed class UpdateUserAtivoRequestValidator : AbstractValidator<UpdateUserAtivoRequest>
{
    public UpdateUserAtivoRequestValidator()
    {
        RuleFor(x => x.IsActive)
            .NotNull().WithMessage("Informe isActive (true ou false).");
    }
}
