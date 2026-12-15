using System.Text.RegularExpressions;
using FluentValidation;
using KhazObras.Application.Dtos.Administracao;

namespace KhazObras.Application.Validators;

/// <summary>
/// PUT /empresa. Tamanhos iguais aos do schema 009 (empresa). CNPJ/CPF: so formato plausivel (11 ou 14 digitos,
/// com ou sem pontuacao); o digito verificador NAO e conferido (decisao: evitar recusar documento valido por
/// regra mal implementada; a tela e interna).
/// </summary>
public sealed class SaveEmpresaRequestValidator : AbstractValidator<SaveEmpresaRequest>
{
    // Espaco LITERAL (nao \s): \n, \r e \t nao podem ser engolidos como pontuacao; \z (nao $) para que um \n final
    // tambem nao passe como "so digitos".
    private static readonly Regex Pontuacao = new(@"[.\-/ ]", RegexOptions.Compiled | RegexOptions.CultureInvariant);
    private static readonly Regex ApenasDigitos = new(@"^[0-9]+\z", RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public SaveEmpresaRequestValidator()
    {
        RuleFor(x => x.Nome)
            .NotEmpty().WithMessage("Informe o nome da empresa.")
            .MaximumLength(150).WithMessage("O nome aceita no maximo 150 caracteres.")
            .Must(SemControle).WithMessage("O nome contem caracteres invalidos.");

        RuleFor(x => x.CnpjCpf)
            .MaximumLength(20).WithMessage("O CNPJ/CPF aceita no maximo 20 caracteres.")
            .Must(SemControle).WithMessage("O CNPJ/CPF contem caracteres invalidos.")
            .Must(CnpjOuCpfPlausivel).WithMessage("Informe um CNPJ (14 digitos) ou CPF (11 digitos), com ou sem pontuacao.");

        RuleFor(x => x.EngenheiroResponsavel)
            .MaximumLength(150).WithMessage("O engenheiro responsavel aceita no maximo 150 caracteres.")
            .Must(SemControle).WithMessage("O engenheiro responsavel contem caracteres invalidos.");

        RuleFor(x => x.Crea)
            .MaximumLength(30).WithMessage("O CREA aceita no maximo 30 caracteres.")
            .Must(SemControle).WithMessage("O CREA contem caracteres invalidos.");

        RuleFor(x => x.Telefone)
            .MaximumLength(30).WithMessage("O telefone aceita no maximo 30 caracteres.")
            .Must(SemControle).WithMessage("O telefone contem caracteres invalidos.");

        RuleFor(x => x.Email)
            .MaximumLength(255).WithMessage("O e-mail aceita no maximo 255 caracteres.")
            .Must(SemControle).WithMessage("O e-mail contem caracteres invalidos.")
            .EmailAddress().WithMessage("E-mail invalido.")
            .When(x => !string.IsNullOrWhiteSpace(x.Email));

        RuleFor(x => x.Endereco)
            .MaximumLength(300).WithMessage("O endereco aceita no maximo 300 caracteres.")
            .Must(SemControle).WithMessage("O endereco contem caracteres invalidos.");
    }

    private static bool SemControle(string? valor) => valor is null || !valor.Any(char.IsControl);

    private static bool CnpjOuCpfPlausivel(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor))
        {
            return true; // opcional
        }

        var digitos = Pontuacao.Replace(valor, string.Empty);
        return ApenasDigitos.IsMatch(digitos) && (digitos.Length == 11 || digitos.Length == 14);
    }
}
