namespace KhazObras.Application.Dtos.Administracao;

/// <summary>
/// Colaborador da equipe fixa, so para Admin/Master. <c>ValorDiaria</c> e custo interno: este DTO nao e
/// usado em nenhuma rota de cliente. <c>Status</c> em PascalCase (<c>Ativo</c>, <c>Inativo</c>).
/// </summary>
public sealed record EquipeMembroResponse(
    Guid Id,
    string Nome,
    string? Funcao,
    string? Contato,
    decimal? ValorDiaria,
    string Status,
    DateTime CreatedAt,
    DateTime UpdatedAt);
