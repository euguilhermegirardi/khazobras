namespace KhazObras.Application.Dtos.Notificacoes;

/// <summary>Cliente que pode receber aviso da obra. So id e nome: sem e-mail, sem hash, sem role.</summary>
public sealed record DestinatarioResponse(Guid Id, string Nome);
