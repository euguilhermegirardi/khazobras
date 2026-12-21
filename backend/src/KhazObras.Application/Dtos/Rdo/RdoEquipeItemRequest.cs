namespace KhazObras.Application.Dtos.Rdo;

/// <summary>Item da equipe do dia no corpo do RDO: funcao (1 a 80) e quantidade (1 a 999). Ambos obrigatorios.</summary>
public sealed record RdoEquipeItemRequest(string? Funcao, int? Quantidade);
