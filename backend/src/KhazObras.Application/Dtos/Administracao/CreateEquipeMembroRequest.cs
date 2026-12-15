namespace KhazObras.Application.Dtos.Administracao;

/// <summary>
/// Corpo do POST /equipe. <c>Status</c> em snake_case (<c>ativo</c> ou <c>inativo</c>), opcional (padrao <c>ativo</c>).
/// <c>ValorDiaria</c> e custo interno (&gt;= 0, ate 2 casas).
/// </summary>
public sealed record CreateEquipeMembroRequest(
    string? Nome,
    string? Funcao,
    string? Contato,
    decimal? ValorDiaria,
    string? Status) : IEquipeMembroCampos;
