using FluentValidation;
using KhazObras.Application.Dtos.Rdo;
using KhazObras.Application.Services;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Validators;

/// <summary>
/// Vocabulario e limites do RDO. Request em snake_case (aparado, sem diferenciar caixa), resposta em PascalCase.
/// </summary>
public static class RdoRegras
{
    public const int FuncaoMaxima = 80;
    public const int QuantidadeMinima = 1;
    public const int QuantidadeMaxima = 999;
    public const int EquipeMaxItens = 30;
    public const int ServicosMaximo = 4000;
    public const int OcorrenciasMaximo = 4000;
    public const int ObservacoesMaximo = 2000;

    /// <summary>Tamanho maximo, no total, do trecho de servicos executados na listagem (acima disso, corta e termina em reticencias).</summary>
    public const int ResumoMaximo = 200;

    public static readonly DateOnly DataMinima = new(2000, 1, 1);

    /// <summary>Valor do banco para o clima (ou null se invalido).</summary>
    public static string? NormalizarClima(string? valor) =>
        valor?.Trim().ToLowerInvariant() switch
        {
            Rdo.ClimaSol => Rdo.ClimaSol,
            Rdo.ClimaNublado => Rdo.ClimaNublado,
            Rdo.ClimaChuva => Rdo.ClimaChuva,
            Rdo.ClimaChuvaForte => Rdo.ClimaChuvaForte,
            _ => null
        };

    /// <summary>Valor do banco para a condicao de trabalho (ou null se invalida).</summary>
    public static string? NormalizarCondicao(string? valor) =>
        valor?.Trim().ToLowerInvariant() switch
        {
            Rdo.CondicaoNormal => Rdo.CondicaoNormal,
            Rdo.CondicaoParcial => Rdo.CondicaoParcial,
            Rdo.CondicaoParalisado => Rdo.CondicaoParalisado,
            _ => null
        };

    public static string ClimaParaResposta(string clima) =>
        clima switch
        {
            Rdo.ClimaNublado => "Nublado",
            Rdo.ClimaChuva => "Chuva",
            Rdo.ClimaChuvaForte => "ChuvaForte",
            _ => "Sol"
        };

    public static string CondicaoParaResposta(string condicao) =>
        condicao switch
        {
            Rdo.CondicaoParcial => "Parcial",
            Rdo.CondicaoParalisado => "Paralisado",
            _ => "Normal"
        };

    /// <summary>Soma das quantidades da equipe.</summary>
    public static int TotalPessoas(IEnumerable<RdoEquipeItem> equipe) => equipe.Sum(i => i.Quantidade);

    /// <summary>
    /// Trecho da listagem, com no maximo <see cref="ResumoMaximo"/> caracteres NO TOTAL: texto maior e cortado (sem partir um
    /// par substituto UTF-16) e termina em reticencias (U+2026), que contam no limite.
    /// </summary>
    public static string Resumir(string texto)
    {
        if (texto.Length <= ResumoMaximo)
        {
            return texto;
        }

        var corte = ResumoMaximo - 1; // 199 caracteres do texto + a reticencia
        if (char.IsHighSurrogate(texto[corte - 1]))
        {
            corte--;
        }

        return texto[..corte].TrimEnd() + "…";
    }
}

/// <summary>
/// Regras compartilhadas por POST e PUT: data obrigatoria entre 2000-01-01 e hoje (Sao Paulo), clima e condicao validos,
/// equipe com 0 a 30 itens (funcao 1 a 80 sem controle e distinta sem diferenciar caixa; quantidade 1 a 999), textos com
/// limites aparados e sem caracteres de controle (texto longo aceita quebra de linha e tabulacao, como o relatorio mensal).
/// </summary>
public abstract class RdoValidatorBase<T> : AbstractValidator<T> where T : IRdoCampos
{
    protected RdoValidatorBase(TimeProvider timeProvider)
    {
        RuleFor(x => x.Data)
            .NotNull().WithMessage("Informe a data do RDO.");

        RuleFor(x => x.Data)
            .Must(d => d!.Value >= RdoRegras.DataMinima).WithMessage("A data nao pode ser anterior a 2000-01-01.")
            .Must(d => d!.Value <= RelogioSaoPaulo.Hoje(timeProvider)).WithMessage("A data nao pode ser futura.")
            .When(x => x.Data is not null);

        RuleFor(x => x.ClimaManha)
            .NotEmpty().WithMessage("Informe o clima da manha.")
            .Must(c => RdoRegras.NormalizarClima(c) is not null)
            .WithMessage("O clima da manha deve ser sol, nublado, chuva ou chuva_forte.");

        RuleFor(x => x.ClimaTarde)
            .NotEmpty().WithMessage("Informe o clima da tarde.")
            .Must(c => RdoRegras.NormalizarClima(c) is not null)
            .WithMessage("O clima da tarde deve ser sol, nublado, chuva ou chuva_forte.");

        RuleFor(x => x.CondicaoTrabalho)
            .NotEmpty().WithMessage("Informe a condicao de trabalho.")
            .Must(c => RdoRegras.NormalizarCondicao(c) is not null)
            .WithMessage("A condicao de trabalho deve ser normal, parcial ou paralisado.");

        RuleFor(x => x.Equipe).Custom(ValidarEquipe);

        RuleFor(x => x.ServicosExecutados)
            .NotEmpty().WithMessage("Informe os servicos executados.")
            .Must(t => t is null || t.Trim().Length <= RdoRegras.ServicosMaximo)
            .WithMessage($"Os servicos executados aceitam no maximo {RdoRegras.ServicosMaximo} caracteres.")
            .Must(RelatorioMensalRegras.ConteudoSemCaracteresInvalidos)
            .WithMessage("Os servicos executados contem caracteres invalidos.");

        RuleFor(x => x.Ocorrencias)
            .Must(t => t is null || t.Trim().Length <= RdoRegras.OcorrenciasMaximo)
            .WithMessage($"As ocorrencias aceitam no maximo {RdoRegras.OcorrenciasMaximo} caracteres.")
            .Must(RelatorioMensalRegras.ConteudoSemCaracteresInvalidos)
            .WithMessage("As ocorrencias contem caracteres invalidos.");

        RuleFor(x => x.Observacoes)
            .Must(t => t is null || t.Trim().Length <= RdoRegras.ObservacoesMaximo)
            .WithMessage($"As observacoes aceitam no maximo {RdoRegras.ObservacoesMaximo} caracteres.")
            .Must(RelatorioMensalRegras.ConteudoSemCaracteresInvalidos)
            .WithMessage("As observacoes contem caracteres invalidos.");
    }

    private static void ValidarEquipe(List<RdoEquipeItemRequest?>? equipe, ValidationContext<T> contexto)
    {
        if (equipe is null)
        {
            return; // ausente = equipe vazia
        }

        if (equipe.Count > RdoRegras.EquipeMaxItens)
        {
            contexto.AddFailure("Equipe", $"A equipe aceita no maximo {RdoRegras.EquipeMaxItens} itens.");
            return;
        }

        var vistas = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < equipe.Count; i++)
        {
            var item = equipe[i];
            if (item is null)
            {
                contexto.AddFailure($"Equipe[{i}]", "O item da equipe nao pode ser nulo.");
                continue;
            }

            var funcao = item.Funcao?.Trim();
            if (string.IsNullOrEmpty(funcao))
            {
                contexto.AddFailure($"Equipe[{i}].Funcao", "Informe a funcao.");
            }
            else if (funcao.Length > RdoRegras.FuncaoMaxima)
            {
                contexto.AddFailure($"Equipe[{i}].Funcao", $"A funcao aceita no maximo {RdoRegras.FuncaoMaxima} caracteres.");
            }
            else if (!DocumentoRegras.SemControle(funcao))
            {
                contexto.AddFailure($"Equipe[{i}].Funcao", "A funcao contem caracteres invalidos.");
            }
            else if (!vistas.Add(funcao))
            {
                contexto.AddFailure($"Equipe[{i}].Funcao", "A funcao esta repetida na equipe.");
            }

            if (item.Quantidade is null or < RdoRegras.QuantidadeMinima or > RdoRegras.QuantidadeMaxima)
            {
                contexto.AddFailure(
                    $"Equipe[{i}].Quantidade",
                    $"A quantidade deve estar entre {RdoRegras.QuantidadeMinima} e {RdoRegras.QuantidadeMaxima}.");
            }
        }
    }
}

public sealed class CreateRdoRequestValidator : RdoValidatorBase<CreateRdoRequest>
{
    public CreateRdoRequestValidator(TimeProvider timeProvider) : base(timeProvider)
    {
    }
}

public sealed class UpdateRdoRequestValidator : RdoValidatorBase<UpdateRdoRequest>
{
    public UpdateRdoRequestValidator(TimeProvider timeProvider) : base(timeProvider)
    {
    }
}
