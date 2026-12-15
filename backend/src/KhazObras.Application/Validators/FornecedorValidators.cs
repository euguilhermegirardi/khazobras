using FluentValidation;
using KhazObras.Application.Dtos.Fornecedores;

namespace KhazObras.Application.Validators;

/// <summary>
/// Regras de fornecedores (schemas 006 e 010) compartilhadas por POST e PUT: nome 1..150, cnpjCpf ate 20 e plausivel
/// (11 ou 14 digitos, sem conferir digito verificador, mesma regra da Empresa), contato ate 150, categoria ate 100,
/// sem caracteres de controle.
/// </summary>
public abstract class FornecedorValidatorBase<T> : AbstractValidator<T> where T : IFornecedorCampos
{
    protected FornecedorValidatorBase()
    {
        RuleFor(x => x.Nome)
            .NotEmpty().WithMessage("Informe o nome do fornecedor.")
            .MaximumLength(150).WithMessage("O nome aceita no maximo 150 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("O nome contem caracteres invalidos.");

        RuleFor(x => x.CnpjCpf)
            .MaximumLength(20).WithMessage("O CNPJ/CPF aceita no maximo 20 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("O CNPJ/CPF contem caracteres invalidos.")
            .Must(DocumentoRegras.CnpjOuCpfPlausivel).WithMessage("Informe um CNPJ (14 digitos) ou CPF (11 digitos), com ou sem pontuacao.");

        RuleFor(x => x.Contato)
            .MaximumLength(150).WithMessage("O contato aceita no maximo 150 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("O contato contem caracteres invalidos.");

        RuleFor(x => x.Categoria)
            .MaximumLength(100).WithMessage("A categoria aceita no maximo 100 caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("A categoria contem caracteres invalidos.");
    }
}

public sealed class CreateFornecedorRequestValidator : FornecedorValidatorBase<CreateFornecedorRequest>
{
}

public sealed class UpdateFornecedorRequestValidator : FornecedorValidatorBase<UpdateFornecedorRequest>
{
    public UpdateFornecedorRequestValidator()
    {
        // No PUT o ativo e obrigatorio (substituicao completa; evita reativar/desativar sem querer).
        RuleFor(x => x.Ativo).NotNull().WithMessage("Informe se o fornecedor esta ativo.");
    }
}
