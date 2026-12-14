namespace KhazObras.Application.Abstractions;

/// <summary>Violacao da unicidade de e-mail ao criar usuario (e-mail ja usado ou corrida entre dois pedidos).</summary>
public sealed class EmailDuplicadoException : Exception
{
    public EmailDuplicadoException()
        : base("Ja existe um usuario com esse e-mail.")
    {
    }
}
