namespace KhazObras.Application.Abstractions;

/// <summary>Violacao da unicidade (obra_id, data) do RDO (SQLSTATE 23505): corrida entre dois pedidos para o mesmo dia.</summary>
public sealed class RdoDataDuplicadaException : Exception
{
    public RdoDataDuplicadaException()
        : base("Ja existe um RDO desta obra nesta data.")
    {
    }
}
