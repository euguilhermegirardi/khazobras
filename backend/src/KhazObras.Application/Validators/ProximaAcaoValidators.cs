using FluentValidation;
using KhazObras.Application.Dtos.ProximasAcoes;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Validators;

/// <summary>Vocabulario de status das proximas acoes: request em snake_case, resposta em PascalCase.</summary>
public static class ProximaAcaoStatusRegras
{
    public const int DescricaoMaxima = 300;
    public const int ResponsavelMaximo = 120;
    public const int BuscaMaxima = 150;

    public static readonly DateOnly PrazoMinimo = new(2000, 1, 1);
    public static readonly DateOnly PrazoMaximo = new(2100, 12, 31);

    /// <summary>Valor do banco (snake_case) a partir do texto do request (aparado, sem diferenciar caixa); null se invalido.</summary>
    public static string? Normalizar(string? valor) =>
        valor?.Trim().ToLowerInvariant() switch
        {
            ProximaAcao.Pendente => ProximaAcao.Pendente,
            ProximaAcao.EmAndamento => ProximaAcao.EmAndamento,
            ProximaAcao.Concluida => ProximaAcao.Concluida,
            _ => null
        };

    /// <summary>Nome PascalCase devolvido na resposta.</summary>
    public static string ParaResposta(string status) =>
        status switch
        {
            ProximaAcao.EmAndamento => "EmAndamento",
            ProximaAcao.Concluida => "Concluida",
            _ => "Pendente"
        };
}

/// <summary>
/// Regras compartilhadas por POST e PUT: descricao 1..300 (aparada), responsavel ate 120 (opcional), prazo opcional entre
/// 2000-01-01 e 2100-12-31, sem caracteres de controle (um NUL derrubaria o Postgres). O status e tratado em cada subclasse.
/// </summary>
public abstract class ProximaAcaoValidatorBase<T> : AbstractValidator<T> where T : IProximaAcaoCampos
{
    protected const string MensagemStatus = "O status deve ser pendente, em_andamento ou concluida.";

    protected ProximaAcaoValidatorBase()
    {
        RuleFor(x => x.Descricao)
            .NotEmpty().WithMessage("Informe a descricao da acao.")
            .Must(d => d is null || d.Trim().Length <= ProximaAcaoStatusRegras.DescricaoMaxima)
            .WithMessage($"A descricao aceita no maximo {ProximaAcaoStatusRegras.DescricaoMaxima} caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("A descricao contem caracteres invalidos.");

        RuleFor(x => x.Responsavel)
            .Must(r => r is null || r.Trim().Length <= ProximaAcaoStatusRegras.ResponsavelMaximo)
            .WithMessage($"O responsavel aceita no maximo {ProximaAcaoStatusRegras.ResponsavelMaximo} caracteres.")
            .Must(DocumentoRegras.SemControle).WithMessage("O responsavel contem caracteres invalidos.");

        RuleFor(x => x.Prazo)
            .Must(p => p is null || (p >= ProximaAcaoStatusRegras.PrazoMinimo && p <= ProximaAcaoStatusRegras.PrazoMaximo))
            .WithMessage("O prazo deve estar entre 2000-01-01 e 2100-12-31.");
    }
}

/// <summary>POST: status opcional (padrao pendente); se vier, precisa ser valido (inclusive texto vazio = invalido).</summary>
public sealed class CreateProximaAcaoRequestValidator : ProximaAcaoValidatorBase<CreateProximaAcaoRequest>
{
    public CreateProximaAcaoRequestValidator()
    {
        RuleFor(x => x.Status)
            .Must(s => ProximaAcaoStatusRegras.Normalizar(s) is not null)
            .When(x => x.Status is not null)
            .WithMessage(MensagemStatus);
    }
}

/// <summary>PUT (substituicao completa): status obrigatorio e valido.</summary>
public sealed class UpdateProximaAcaoRequestValidator : ProximaAcaoValidatorBase<UpdateProximaAcaoRequest>
{
    public UpdateProximaAcaoRequestValidator()
    {
        RuleFor(x => x.Status)
            .NotEmpty().WithMessage("Informe o status da acao.")
            .Must(s => ProximaAcaoStatusRegras.Normalizar(s) is not null).WithMessage(MensagemStatus);
    }
}
