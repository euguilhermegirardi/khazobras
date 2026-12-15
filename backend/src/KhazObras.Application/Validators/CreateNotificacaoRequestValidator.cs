using FluentValidation;
using KhazObras.Application.Dtos.Notificacoes;
using KhazObras.Domain.Notificacoes;

namespace KhazObras.Application.Validators;

public sealed class CreateNotificacaoRequestValidator : AbstractValidator<CreateNotificacaoRequest>
{
    public CreateNotificacaoRequestValidator()
    {
        RuleFor(x => x.ObraId).NotEmpty().WithMessage("Informe a obra.");
        RuleFor(x => x.UserId).NotEmpty().WithMessage("Informe o destinatario.");

        RuleFor(x => x.Modulos)
            .Custom((modulos, context) =>
            {
                if (!NotificacaoModulos.TryNormalizar(modulos, out _, out var erro))
                {
                    context.AddFailure("Modulos", erro!);
                }
            });

        RuleFor(x => x.Canal)
            .NotEmpty().WithMessage("Informe o canal.")
            .MaximumLength(NotificacaoModulos.TamanhoMaximoCanal)
            .WithMessage($"O canal deve ter no maximo {NotificacaoModulos.TamanhoMaximoCanal} caracteres.");
    }
}
