using FluentValidation;
using KhazObras.Application.Dtos.Notificacoes;
using KhazObras.Domain.Notificacoes;

namespace KhazObras.Application.Validators;

public sealed class NotificarObraRequestValidator : AbstractValidator<NotificarObraRequest>
{
    public NotificarObraRequestValidator()
    {
        RuleFor(x => x.Modulos)
            .Custom((modulos, context) =>
            {
                if (!NotificacaoModulos.TryNormalizar(modulos, out _, out var erro))
                {
                    context.AddFailure("Modulos", erro!);
                }
            });
    }
}
