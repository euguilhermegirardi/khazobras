namespace KhazObras.Application.Dtos.ProximasAcoes;

/// <summary>
/// Corpo do PUT /obras/{obraId}/proximas-acoes/{id}: substituicao completa. Responsavel e prazo ausentes ou nulos
/// limpam o campo; <c>Status</c> e obrigatorio (snake_case: pendente, em_andamento ou concluida).
/// </summary>
public sealed record UpdateProximaAcaoRequest(string? Descricao, string? Responsavel, DateOnly? Prazo, string? Status) : IProximaAcaoCampos;
