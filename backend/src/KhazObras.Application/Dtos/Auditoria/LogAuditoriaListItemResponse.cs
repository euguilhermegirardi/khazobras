using System.Text.Json.Nodes;

namespace KhazObras.Application.Dtos.Auditoria;

/// <summary>
/// Item da listagem geral de auditoria (somente Master). <c>Detalhes</c> sai como OBJETO JSON ja mascarado
/// (null se vazio ou ilegivel); valores de chaves sensiveis viram <c>"***"</c>. Sem autor = acao do sistema;
/// <c>UserId</c> com <c>UsuarioNome</c> nulo = usuario removido.
/// </summary>
public sealed record LogAuditoriaListItemResponse(
    Guid Id,
    Guid? UserId,
    string? UsuarioNome,
    string? UsuarioEmail,
    string Acao,
    string Entidade,
    Guid? EntidadeId,
    JsonNode? Detalhes,
    DateTime CreatedAt);

/// <summary>Valores distintos e ordenados para os filtros da tela (ate 500 acoes e 200 entidades).</summary>
public sealed record LogAuditoriaOpcoesResponse(IReadOnlyList<string> Acoes, IReadOnlyList<string> Entidades);
