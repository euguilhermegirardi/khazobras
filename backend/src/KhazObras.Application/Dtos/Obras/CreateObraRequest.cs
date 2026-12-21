namespace KhazObras.Application.Dtos.Obras;

/// <summary>
/// Corpo do POST /obras. <c>ClienteNome</c> (opcional, ate 150) e so texto informativo: nao concede acesso a ninguem
/// (o vinculo cliente-obra e <c>user_obra</c>, so do Master). Vazio/espacos = null. Fica por ultimo para nao mudar a ordem
/// posicional dos demais parametros.
/// </summary>
public sealed record CreateObraRequest(
    string Nome,
    string? Endereco,
    decimal ValorContratado,
    DateOnly? DataInicio,
    DateOnly? DataPrevisaoTermino,
    string? ClienteNome = null) : IObraCampos;
