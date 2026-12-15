namespace KhazObras.Application.Dtos.Notificacoes;

/// <summary>Corpo de POST /obras/{obraId}/notificacoes: modulos atualizados (chaves da lista fechada).</summary>
public sealed record NotificarObraRequest(List<string> Modulos);
