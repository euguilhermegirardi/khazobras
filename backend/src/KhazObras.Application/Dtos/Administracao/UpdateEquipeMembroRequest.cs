namespace KhazObras.Application.Dtos.Administracao;

/// <summary>
/// Corpo do PUT /equipe/{id} (substitui todos os campos; omitido = sem valor). <c>Status</c> e obrigatorio,
/// em snake_case (<c>ativo</c> ou <c>inativo</c>).
/// </summary>
public sealed record UpdateEquipeMembroRequest(
    string? Nome,
    string? Funcao,
    string? Contato,
    decimal? ValorDiaria,
    string? Status) : IEquipeMembroCampos;
