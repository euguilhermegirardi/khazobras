using Microsoft.AspNetCore.Diagnostics;

namespace KhazObras.Api.Middlewares;

public sealed class GlobalExceptionHandler : IExceptionHandler
{
    private readonly ILogger<GlobalExceptionHandler> _logger;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger)
    {
        _logger = logger;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var requestId = httpContext.TraceIdentifier;

        // Corpo/parametro malformado (JSON quebrado, "ativo": "abc", ?ativo=abc) e erro do cliente, nao do servidor.
        // Em Development o minimal API lanca BadHttpRequestException (em producao ja responde 400 sozinho).
        if (exception is BadHttpRequestException badRequest)
        {
            _logger.LogWarning("Requisicao invalida. RequestId: {RequestId}, Path: {Path}", requestId, httpContext.Request.Path);

            httpContext.Response.StatusCode = badRequest.StatusCode;
            httpContext.Response.ContentType = "application/json";
            await httpContext.Response.WriteAsJsonAsync(
                new { requestId, message = "Requisição inválida." },
                cancellationToken);
            return true;
        }

        _logger.LogError(
            exception,
            "Erro nao tratado. RequestId: {RequestId}, Path: {Path}",
            requestId,
            httpContext.Request.Path);

        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;
        httpContext.Response.ContentType = "application/json";

        await httpContext.Response.WriteAsJsonAsync(
            new
            {
                requestId,
                message = "Erro inesperado. Consulte os logs com o requestId informado."
            },
            cancellationToken);

        return true;
    }
}