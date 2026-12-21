namespace KhazObras.Application.Dtos.Rdo;

public sealed record RdoEquipeItemResponse(string Funcao, int Quantidade);

/// <summary>
/// RDO completo (so rotas Admin/Master devolvem este tipo; nenhum DTO de cliente o alcanca). Clima em PascalCase
/// (Sol, Nublado, Chuva, ChuvaForte); condicao em PascalCase (Normal, Parcial, Paralisado). <c>TotalPessoas</c> e a soma das
/// quantidades da equipe. <c>CriadoPor</c> e o nome do autor (null se nao houver).
/// </summary>
public sealed record RdoResponse(
    Guid Id,
    Guid ObraId,
    DateOnly Data,
    string ClimaManha,
    string ClimaTarde,
    string CondicaoTrabalho,
    IReadOnlyList<RdoEquipeItemResponse> Equipe,
    int TotalPessoas,
    string ServicosExecutados,
    string? Ocorrencias,
    string? Observacoes,
    string? CriadoPor,
    DateTime CreatedAt,
    DateTime UpdatedAt);
