namespace KhazObras.Application.Abstractions;

/// <summary>
/// Filtros opcionais da listagem geral de auditoria (todos aplicados no SQL, combinados com E). <c>De</c> e
/// <c>AteExclusivo</c> sao instantes UTC: <c>de</c> inclusivo a 00:00 UTC e <c>ate</c> inclusivo vira o dia seguinte a 00:00 UTC
/// (exclusivo). <c>Busca</c> e texto literal (ja aparado, nunca vazio).
/// </summary>
public sealed record LogAuditoriaFiltro(
    string? Acao = null,
    string? Entidade = null,
    Guid? UserId = null,
    DateTime? De = null,
    DateTime? AteExclusivo = null,
    string? Busca = null);

/// <summary>Valores distintos de acao e de entidade ja gravados (para os filtros da tela).</summary>
public sealed record LogAuditoriaOpcoes(IReadOnlyList<string> Acoes, IReadOnlyList<string> Entidades);
