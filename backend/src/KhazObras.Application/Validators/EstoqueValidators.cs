using FluentValidation;
using KhazObras.Application.Dtos.Estoque;

namespace KhazObras.Application.Validators;

/// <summary>
/// Regras de itens de estoque (schema 006) compartilhadas por POST e PUT: nome 1..150 e unidade 1..20 (texto livre),
/// sem caracteres de controle.
/// </summary>
public abstract class EstoqueItemValidatorBase<T> : AbstractValidator<T> where T : IEstoqueItemCampos
{
    protected EstoqueItemValidatorBase()
    {
        RuleFor(x => x.Nome)
            .NotEmpty().WithMessage("Informe o nome do item.")
            .Must(n => n is null || n.Trim().Length <= 150).WithMessage("O nome aceita no maximo 150 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("O nome contem caracteres invalidos.");

        RuleFor(x => x.Unidade)
            .NotEmpty().WithMessage("Informe a unidade (ex.: kg, m, saco).")
            .Must(u => u is null || u.Trim().Length <= 20).WithMessage("A unidade aceita no maximo 20 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("A unidade contem caracteres invalidos.");
    }
}

public sealed class CreateEstoqueItemRequestValidator : EstoqueItemValidatorBase<CreateEstoqueItemRequest>
{
}

public sealed class UpdateEstoqueItemRequestValidator : EstoqueItemValidatorBase<UpdateEstoqueItemRequest>
{
}

/// <summary>
/// Movimentacao: tipo entrada|saida, quantidade &gt; 0 com ate 2 casas e no maximo o limite de NUMERIC(12,2), data
/// <c>yyyy-MM-dd</c> entre 2000-01-01 e hoje (UTC). Data futura nao e aceita.
/// </summary>
public sealed class CreateMovimentacaoRequestValidator : AbstractValidator<CreateMovimentacaoRequest>
{
    /// <summary>NUMERIC(12,2): 10 digitos inteiros e 2 decimais.</summary>
    public const decimal QuantidadeMaxima = 9_999_999_999.99m;

    public static readonly DateOnly DataMinima = new(2000, 1, 1);

    public CreateMovimentacaoRequestValidator()
    {
        RuleFor(x => x.Tipo)
            .NotEmpty().WithMessage("Informe o tipo da movimentacao (entrada ou saida).")
            .Must(t => t is null || t.Trim().ToLowerInvariant() is "entrada" or "saida")
            .WithMessage("O tipo deve ser entrada ou saida.");

        RuleFor(x => x.Quantidade)
            .NotNull().WithMessage("Informe a quantidade.")
            .Must(q => q is null || q > 0).WithMessage("A quantidade deve ser maior que zero.")
            .Must(q => q is null || q <= QuantidadeMaxima).WithMessage("A quantidade excede o limite permitido.")
            .Must(q => q is null || decimal.Round(q.Value, 2) == q).WithMessage("A quantidade aceita no maximo 2 casas decimais.");

        RuleFor(x => x.Data)
            .NotNull().WithMessage("Informe a data da movimentacao.")
            .Must(d => d is null || d >= DataMinima).WithMessage("A data da movimentacao e anterior a 2000-01-01.")
            .Must(d => d is null || d <= DateOnly.FromDateTime(DateTime.UtcNow)).WithMessage("A data da movimentacao nao pode ser futura.");
    }
}
