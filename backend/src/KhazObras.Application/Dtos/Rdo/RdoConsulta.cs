namespace KhazObras.Application.Dtos.Rdo;

/// <summary>Parametros ja validados da listagem do RDO (periodo inclusivo, opcional).</summary>
public sealed record RdoConsulta(int PageIndex, int PageSize, DateOnly? DataInicio, DateOnly? DataFim);
