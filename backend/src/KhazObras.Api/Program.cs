using KhazObras.Application.Dtos.CurvaS;
using KhazObras.Application.Dtos.Dashboard;
using KhazObras.Application.Dtos.Rentabilidade;
using KhazObras.Application.Dtos.Kpis;
using KhazObras.Application.Dtos.Notificacoes;
using KhazObras.Application.Dtos.Administracao;
using KhazObras.Application.Dtos.Auditoria;
using KhazObras.Application.Dtos.Fornecedores;
using KhazObras.Application.Dtos.Prestadores;
using KhazObras.Application.Dtos.Estoque;
using KhazObras.Application.Dtos.Pipelines;
using KhazObras.Application.Dtos.ProximasAcoes;
using KhazObras.Application.Dtos.Rdo;
using KhazObras.Application.Dtos.Common;
using KhazObras.Application.Dtos.ProjetosDocumentos;
using KhazObras.Application.Dtos.RelatoriosFotograficos;
using KhazObras.Application.Dtos.RelatoriosMensais;
using KhazObras.Application.Dtos.Financeiro;
using KhazObras.Application.Dtos.Medicoes;
using KhazObras.Application.Dtos.Contratos;
using KhazObras.Application.Dtos.Etapas;
using KhazObras.Infrastructure.Storage;
using KhazObras.Infrastructure.Pdf;
using KhazObras.Application.Relatorios;
using FluentValidation;
using KhazObras.Application.Dtos.Obras;
using KhazObras.Infrastructure.Repositories;
using KhazObras.Application.Validators;
using System.Reflection;
using System.Security.Claims;
using System.Text;
using Dapper;
using KhazObras.Api.Middlewares;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Auth;
using KhazObras.Application.Dtos.Users;
using KhazObras.Application.Services;
using KhazObras.Infrastructure.Persistence;
using KhazObras.Infrastructure.Security;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();

// Persistencia
builder.Services.AddSingleton<IDbConnectionFactory, NpgsqlConnectionFactory>();
builder.Services.AddScoped<IUserRepository, UserRepository>();

// Seguranca
builder.Services.AddScoped<IPasswordHasher, PasswordHasherAdapter>();
builder.Services.AddScoped<IJwtTokenGenerator, JwtTokenGenerator>();
builder.Services.AddSingleton<IStorageService, R2StorageService>();

// Application services
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<UserService>();
builder.Services.AddScoped<IObraRepository, ObraRepository>();
builder.Services.AddScoped<ObraService>();
builder.Services.AddScoped<IEtapaRepository, EtapaRepository>();
builder.Services.AddScoped<EtapaService>();
builder.Services.AddScoped<IMedicaoRepository, MedicaoRepository>();
builder.Services.AddScoped<MedicaoService>();
builder.Services.AddScoped<IContratoRepository, ContratoRepository>();
builder.Services.AddScoped<ContratoService>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<IDashboardClienteRepository, DashboardClienteRepository>();
builder.Services.AddScoped<DashboardClienteService>();
builder.Services.AddScoped<IDashboardAdminRepository, DashboardAdminRepository>();
builder.Services.AddScoped<DashboardAdminService>();
builder.Services.AddScoped<CurvaSService>();
builder.Services.AddScoped<IRentabilidadeRepository, RentabilidadeRepository>();
builder.Services.AddScoped<RentabilidadeService>();
builder.Services.AddScoped<KpisService>();
builder.Services.AddScoped<IFinanceiroLancamentoRepository, FinanceiroLancamentoRepository>();
builder.Services.AddScoped<FinanceiroService>();
builder.Services.AddScoped<IRelatorioFotograficoRepository, RelatorioFotograficoRepository>();
builder.Services.AddScoped<RelatorioFotograficoService>();
builder.Services.AddScoped<IRelatorioMensalRepository, RelatorioMensalRepository>();
builder.Services.AddScoped<RelatorioMensalService>();
builder.Services.AddScoped<IProjetoDocumentoRepository, ProjetoDocumentoRepository>();
builder.Services.AddScoped<ProjetoDocumentoService>();
builder.Services.AddScoped<IFornecedorRepository, FornecedorRepository>();
builder.Services.AddScoped<FornecedorService>();
builder.Services.AddScoped<IPrestadorRepository, PrestadorRepository>();
builder.Services.AddScoped<PrestadorService>();
builder.Services.AddScoped<IEstoqueRepository, EstoqueRepository>();
builder.Services.AddScoped<EstoqueService>();
builder.Services.AddScoped<IProximaAcaoRepository, ProximaAcaoRepository>();
builder.Services.AddScoped<ProximaAcaoService>();
builder.Services.AddScoped<IRdoRepository, RdoRepository>();
builder.Services.AddScoped<RdoService>();
builder.Services.AddScoped<IPipelineRepository, PipelineRepository>();
builder.Services.AddScoped<PipelineService>();
builder.Services.AddScoped<INotificacaoRepository, NotificacaoRepository>();
builder.Services.AddScoped<NotificacaoService>();
builder.Services.AddScoped<NotificacaoEnvioService>();
builder.Services.AddScoped<IEmpresaRepository, EmpresaRepository>();
builder.Services.AddScoped<EmpresaService>();
builder.Services.AddScoped<IEquipeRepository, EquipeRepository>();
builder.Services.AddScoped<EquipeService>();
builder.Services.AddScoped<ILogAuditoriaRepository, LogAuditoriaRepository>();
builder.Services.AddScoped<LogAuditoriaService>();
builder.Services.AddScoped<IUserObraRepository, UserObraRepository>();
builder.Services.AddScoped<ObraAccessService>();

// PDF consolidado final da obra: adaptador QuestPDF (licenca Community configurada no construtor estatico do adaptador),
// limitador SINGLETON (2 geracoes simultaneas na instancia, 60 s no total) e o servico que monta o modelo.
builder.Services.AddSingleton<IRelatorioConsolidadoPdf, QuestPdfRelatorioConsolidado>();
builder.Services.AddSingleton<RelatorioConsolidadoLimitador>(_ => RelatorioConsolidadoLimitador.Padrao());
builder.Services.AddScoped<RelatorioConsolidadoService>();
builder.Services.AddValidatorsFromAssemblyContaining<CreateObraRequestValidator>();

// Erro global
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();

// Autenticacao JWT
var jwtSecret = builder.Configuration["Jwt:Secret"]!;
var jwtIssuer = builder.Configuration["Jwt:Issuer"]!;
var jwtAudience = builder.Configuration["Jwt:Audience"]!;

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtIssuer,
            ValidateAudience = true,
            ValidAudience = jwtAudience,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret))
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("MasterOnly", policy => policy.RequireRole("Master"));
    options.AddPolicy("AdminOrMaster", policy => policy.RequireRole("Admin", "Master"));
    // Aprovacao de medicao e ato do cliente (SPEC secao 5 item 4 e secao 8). Admin/Master nao aprovam no lugar dele.
    options.AddPolicy("ClientOnly", policy => policy.RequireRole("Client"));
});

// CORS: libera SOMENTE a(s) origem(ns) exata(s) do frontend. Nunca AllowAnyOrigin.
// Producao: Cors__AllowedOrigins__0=https://app.exemplo.com.br (variavel de ambiente).
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
if (allowedOrigins.Length == 0 && builder.Environment.IsDevelopment())
{
    allowedOrigins = ["http://localhost:5173"];
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy => policy
        .WithOrigins(allowedOrigins)
        .WithMethods("GET", "POST", "PUT", "PATCH", "DELETE")
        .WithHeaders("Authorization", "Content-Type")
        .WithExposedHeaders("Content-Disposition", "Retry-After"));
});

var app = builder.Build();

app.UseExceptionHandler();

// Documento OpenAPI (lista de rotas) so em desenvolvimento: em producao /openapi/v1.json nao existe (404).
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();

app.UseCors("Frontend");

app.UseAuthentication();
app.UseAuthorization();

// Versao publica da API (ex.: "1.0.0"). Corta o sufixo "+commit" que o SDK acrescenta; nada alem da versao e exposto.
var appVersion = typeof(Program).Assembly
    .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion?
    .Split('+')[0] ?? "desconhecida";
if (string.IsNullOrWhiteSpace(appVersion)) appVersion = "desconhecida";

app.MapGet("/healthcheck", async (IDbConnectionFactory dbFactory, ILogger<Program> logger) =>
{
    try
    {
        using var connection = dbFactory.CreateConnection();
        await connection.ExecuteScalarAsync<int>("SELECT 1");
        return Results.Ok(new { status = "healthy", database = "connected", version = appVersion });
    }
    catch (Exception ex)
    {
        logger.LogError(ex, "Healthcheck falhou - banco de dados indisponivel");
        return Results.Problem(
            detail: "Banco de dados indisponivel.",
            statusCode: 500,
            title: "Servico indisponivel");
    }
})
.WithName("HealthCheck")
.WithDescription("Verifica a saúde da API e conectividade com o banco de dados");

app.MapPost("/auth/login", async (LoginRequest request, AuthService authService) =>
{
    var result = await authService.LoginAsync(request);
    return result is null ? Results.Unauthorized() : Results.Ok(result);
})
.WithName("Login")
.WithDescription("Autentica usuário e retorna JWT token com 8h de expiração");

app.MapPost("/users", async (CreateUserRequest request, IValidator<CreateUserRequest> validator, UserService userService, ClaimsPrincipal principal) =>
{
    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var createdByUserId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    try
    {
        var result = await userService.CreateAsync(request, createdByUserId);
        return Results.Created($"/users/{result.Id}", result);
    }
    catch (EmailDuplicadoException)
    {
        return Results.Conflict(new { message = "Ja existe um usuario com esse e-mail." });
    }
})
.RequireAuthorization("MasterOnly")
.WithName("CreateUser")
.WithDescription("Cria novo usuário (somente Master). Roles: Master, Admin, Client. E-mail repetido = 409; audita usuario_criado");

app.MapGet("/users/me", async (ClaimsPrincipal principal, IUserRepository userRepository) =>
{
    var userId = Guid.Parse(principal.FindFirstValue(ClaimTypes.NameIdentifier)!);
    var user = await userRepository.GetByIdAsync(userId);

    return user is null
        ? Results.NotFound()
        : Results.Ok(new UserResponse(user.Id, user.Name, user.Email, user.Role.ToString(), user.IsActive, user.CreatedAt));
})
.RequireAuthorization()
.WithName("GetMe")
.WithDescription("Retorna dados do usuário autenticado");

app.MapPost("/obras", async (CreateObraRequest request, IValidator<CreateObraRequest> validator, ObraService obraService, ClaimsPrincipal principal) =>
{
    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await obraService.CreateAsync(request, actorId);
    return result is null ? Results.Unauthorized() : Results.Created($"/obras/{result.Id}", result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateObra")
.WithTags("Obras")
.WithSummary("Criar obra")
.WithDescription("Cria nova obra em andamento (Admin/Master); 201 com Location e o corpo da obra; audita obra_criada. clienteNome é opcional (até 150, aparado, vazio = null, sem controle/bidi), só informativo: não concede acesso (o vínculo é user_obra, só Master). Usuário do token inexistente = 401 sem gravar")
.Produces<KhazObras.Application.Dtos.Obras.ObraResponse>(StatusCodes.Status201Created)
.ProducesValidationProblem();

app.MapPut("/obras/{id:guid}", async (Guid id, UpdateObraRequest request, IValidator<UpdateObraRequest> validator, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Ordem: obra 404 -> acesso 403 -> corpo 400 -> gravação (SQL por id) -> auditoria.
    if (await obraService.GetByIdAsync(id) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, id);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await obraService.UpdateAsync(id, request, actorId);
    return result.Status switch
    {
        ObraAtualizacaoStatus.AtorInexistente => Results.Unauthorized(),
        ObraAtualizacaoStatus.NaoEncontrada => Results.NotFound(),
        _ => Results.Ok(result.Obra)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateObra")
.WithTags("Obras")
.WithSummary("Editar obra")
.WithDescription("Substitui nome, endereço, clienteNome, valorContratado, dataInicio, dataPrevisaoTermino e status (em_andamento, concluida, pausada; obrigatório). Substituição completa: clienteNome ausente, null, vazio ou só espaços limpa o cliente (texto informativo, não concede acesso). Obra inexistente = 404 (antes do corpo); sem acesso = 403; corpo inválido = 400. Não apaga nada: reduzir o valor contratado abaixo do medido é permitido (saldo negativo nos dashboards). Audita obra_atualizada (só os nomes dos campos alterados)")
.Produces<KhazObras.Application.Dtos.Obras.ObraResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapGet("/obras/{id:guid}", async (Guid id, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, id);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await obraService.GetByIdAsync(id);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetObraById")
.WithDescription("Retorna detalhes de uma obra específica (acesso restrito por obra), inclusive clienteNome (texto informativo; o Client vê o da própria obra)");

app.MapGet("/obras", async (ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, int pageIndex = 0, int pageSize = 20) =>
{
    if (pageIndex < 0 || pageSize < 1 || pageSize > 100)
    {
        return Results.BadRequest(new { message = "pageIndex deve ser >= 0 e pageSize deve estar entre 1 e 100." });
    }

    // Visibilidade no SQL: Client só recebe as obras vinculadas em user_obra (JOIN), paginadas como as do Admin.
    if (!accessService.IsAdminOrMaster(principal))
    {
        var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
        return Results.Ok(await obraService.GetByUserAsync(userId, pageIndex, pageSize));
    }

    var result = await obraService.GetPagedAsync(pageIndex, pageSize);
    return Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetObras")
.WithTags("Obras")
.WithDescription("Lista as obras (paginado, pageSize 1..100, mais nova primeiro). Admin/Master: todas. Cliente: só as vinculadas ao seu login (filtro no SQL). Cada item traz clienteNome (string ou null). pageIndex/pageSize inválidos = 400");

app.MapPost("/etapas", async (CreateEtapaRequest request, IValidator<CreateEtapaRequest> validator, EtapaService etapaService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, request.ObraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await etapaService.CreateAsync(request, actorId);
    return Results.Created($"/etapas/{result.Id}", result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateEtapa")
.WithDescription("Cria etapa (fase) em uma obra; audita etapa_criada");

app.MapGet("/etapas/{id:guid}", async (Guid id, EtapaService etapaService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await etapaService.ResolveEtapaAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await etapaService.GetByIdAndObraAsync(id, obraId.Value);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetEtapaById")
.WithDescription("Retorna detalhes de uma etapa específica");

app.MapPut("/etapas/{id:guid}", async (Guid id, UpdateEtapaRequest request, IValidator<UpdateEtapaRequest> validator, EtapaService etapaService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await etapaService.ResolveEtapaAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await etapaService.UpdateAsync(id, obraId.Value, request, actorId);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateEtapa")
.WithDescription("Atualiza etapa (nome, ordem, peso, datas previstas e reais, status e % concluido); audita etapa_atualizada");

app.MapGet("/obras/{obraId:guid}/etapas",async (Guid obraId, EtapaService etapaService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await etapaService.GetByObraIdAsync(obraId);
    return Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetEtapasByObra")
.WithDescription("Lista todas as etapas de uma obra");

app.MapPost("/medicoes", async (CreateMedicaoRequest request, IValidator<CreateMedicaoRequest> validator, MedicaoService medicaoService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, request.ObraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var created = await medicaoService.CreateAsync(request, userId);

    if (created.Status == MedicaoCreateStatus.ObraNaoEncontrada)
    {
        return Results.NotFound();
    }

    if (created.Status == MedicaoCreateStatus.EtapaInvalida)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["EtapaId"] = ["A etapa informada nao existe nesta obra."]
        });
    }

    if (created.Status == MedicaoCreateStatus.NumeroDuplicado)
    {
        return Results.Conflict(new { message = "Ja existe uma medicao com este numero nesta obra." });
    }

    return Results.Created($"/medicoes/{created.Medicao!.Id}", created.Medicao);
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateMedicao")
.WithDescription("Cria medição para uma obra (somente Admin/Master). Estados: pending_approval → approved → invoice_issued. Etapa precisa ser da mesma obra; número único por obra (409)");

app.MapGet("/medicoes/{id:guid}", async (Guid id, MedicaoService medicaoService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await medicaoService.ResolveMedicaoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await medicaoService.GetByIdAndObraAsync(id, obraId.Value);
    if (result is null)
    {
        return Results.NotFound();
    }

    // Cliente recebe a visão reduzida (sem ApprovedByUserId); Admin/Master, a completa.
    return accessService.IsAdminOrMaster(principal)
        ? Results.Ok(result)
        : Results.Ok(MedicaoService.ToClienteView(result));
})
.RequireAuthorization()
.WithName("GetMedicaoById")
.WithDescription("Retorna detalhes de uma medição (cliente: visão reduzida, sem ids internos de usuário)");

app.MapGet("/obras/{obraId:guid}/medicoes", async (Guid obraId, MedicaoService medicaoService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await medicaoService.GetByObraIdAsync(obraId);

    // Array puro (contrato do Fechamento). Cliente recebe a visão reduzida; Admin/Master, a completa.
    if (accessService.IsAdminOrMaster(principal))
    {
        return Results.Ok(result);
    }

    return Results.Ok(result.Select(MedicaoService.ToClienteView).ToList());
})
.RequireAuthorization()
.WithName("GetMedicoesByObra")
.WithDescription("Lista todas as medições de uma obra, com itens, sem paginação (cliente: visão reduzida, sem ids internos de usuário)");

app.MapGet("/obras/{obraId:guid}/medicoes/resumo", async (Guid obraId, MedicaoService medicaoService, ObraAccessService accessService, ClaimsPrincipal principal, int pageIndex = 0, int pageSize = 20, string? status = null) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (pageIndex < 0 || pageSize < 1 || pageSize > 100)
    {
        return Results.BadRequest(new { message = "pageIndex deve ser >= 0 e pageSize deve estar entre 1 e 100." });
    }

    if (!MedicaoService.TryParseStatusFiltro(status, out var statusFiltro))
    {
        return Results.BadRequest(new { message = "status deve ser pending_approval, approved ou invoice_issued." });
    }

    var result = await medicaoService.GetResumoPagedByObraIdAsync(obraId, pageIndex, pageSize, statusFiltro);
    return Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetMedicoesResumoByObra")
.WithDescription("Lista de acompanhamento das medições da obra (paginada, mais nova primeiro, sem itens; filtro opcional por status). Somente Admin/Master");

app.MapPost("/medicoes/{id:guid}/approve", async (Guid id, ClaimsPrincipal principal, MedicaoService medicaoService, ObraAccessService accessService) =>
{
    var obraId = await medicaoService.ResolveMedicaoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);

    try
    {
        var result = await medicaoService.ApproveAsync(id, obraId.Value, userId);
        return result is null
            ? Results.NotFound()
            : Results.Ok(MedicaoService.ToClienteView(result));
    }
    catch (InvalidOperationException ex)
    {
        return Results.Conflict(new { message = ex.Message });
    }
})
.RequireAuthorization("ClientOnly")
.WithName("ApproveMedicao")
.WithDescription("Aprova medição (transição: pending_approval → approved). Somente o cliente da obra; Admin/Master recebem 403. Resposta na visão do cliente");

app.MapPost("/medicoes/{id:guid}/issue-invoice", async (Guid id, IssueInvoiceRequest request, IValidator<IssueInvoiceRequest> validator, MedicaoService medicaoService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await medicaoService.ResolveMedicaoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);

    try
    {
        var result = await medicaoService.IssueInvoiceAsync(id, obraId.Value, request.NfNumber, userId);
        return result is null ? Results.NotFound() : Results.Ok(result);
    }
    catch (InvalidOperationException ex)
    {
        return Results.Conflict(new { message = ex.Message });
    }
})
.RequireAuthorization("AdminOrMaster")
.WithName("IssueMedicaoInvoice")
.WithDescription("Emite nota fiscal para medição (transição: approved → invoice_issued; outro status = 409). Somente Admin/Master");

app.MapPost("/contratos", async (CreateContratoRequest request, IValidator<CreateContratoRequest> validator, ContratoService contratoService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, request.ObraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var created = await contratoService.CreateAsync(request, userId);

    if (created.Status == ContratoCreateStatus.ObraNaoEncontrada)
    {
        return Results.NotFound();
    }

    if (created.Status == ContratoCreateStatus.NumeroDuplicado)
    {
        return Results.Conflict(new { message = "Ja existe um contrato com este numero nesta obra." });
    }

    return Results.Created($"/contratos/{created.Contrato!.Id}", created.Contrato);
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateContrato")
.WithDescription("Cria contrato para uma obra (somente Admin/Master). Número único por obra (409); valor > 0 com 2 casas");

app.MapGet("/obras/{obraId:guid}/contratos", async (Guid obraId, ContratoService contratoService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await contratoService.GetByObraIdAsync(obraId);

    // Array puro. Cliente recebe a visão reduzida (sem datas internas); Admin/Master, a completa.
    if (accessService.IsAdminOrMaster(principal))
    {
        return Results.Ok(result);
    }

    return Results.Ok(result.Select(c => ContratoService.ToClienteView(c)).ToList());
})
.RequireAuthorization()
.WithName("GetContratosByObra")
.WithDescription("Lista os contratos de uma obra com total pago e saldo a pagar calculados no servidor (cliente: visão reduzida)");

app.MapGet("/obras/{obraId:guid}/dashboard", async (Guid obraId, DashboardClienteService dashboardService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken cancellationToken) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // DTO unico e seguro para qualquer papel: so valores contratados/medidos, nunca custo real nem margem.
    var dashboard = await dashboardService.GetAsync(obraId, cancellationToken);
    return dashboard is null ? Results.NotFound() : Results.Ok(dashboard);
})
.RequireAuthorization()
.WithName("GetDashboardCliente")
.WithDescription("Dashboard da obra para o cliente: avanço físico, prazo, valores contratado/medido, avanço por etapa e medido por mês (DTO único, sem custo real nem margem)");

// Dashboard ADMIN da obra: custo real, margem, SPI e CPI. Rota e DTO separados do dashboard do cliente (regra 7 do CLAUDE.md):
// so Admin/Master (AdminOrMaster); Client = 403, sem token = 401. Ordem: obra 404 -> acesso 403 -> consultas presas a obra_id.
app.MapGet("/obras/{obraId:guid}/dashboard-admin", async (Guid obraId, DashboardAdminService dashboardService, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken cancellationToken) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var dashboard = await dashboardService.GetObraAsync(obraId, cancellationToken);
    return dashboard is null ? Results.NotFound() : Results.Ok(dashboard);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetDashboardAdmin")
.WithTags("Dashboard admin")
.WithSummary("Dashboard admin da obra")
.WithDescription("Indicadores internos da obra (custo real, margem, avanço real x planejado, SPI, CPI, prazo, custo por categoria, série mensal e etapas). FÓRMULAS PROVISÓRIAS (formulasProvisorias: true). Somente Admin/Master; cliente recebe 403. Obra inexistente = 404")
.Produces<DashboardAdminResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

// Curva S da obra: exclusiva do admin (SPEC secao 6; o cliente nao ve Curva S). Sem parametros de query na 1.0.0.
// Ordem: obra 404 -> acesso 403 -> leitura das etapas presa a obra_id. Sem etapas = 200 com pontos vazios.
app.MapGet("/obras/{obraId:guid}/curva-s", async (Guid obraId, CurvaSService curvaSService, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken cancellationToken) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    return Results.Ok(await curvaSService.GetAsync(obraId, cancellationToken));
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetCurvaS")
.WithTags("Curva S")
.WithSummary("Curva S da obra")
.WithDescription("Série mensal (dia 1 de cada mês, mais o ponto de hoje) de avanço planejado x real, em %. O real do passado é uma ESTIMATIVA (não há histórico de avanço): formulasProvisorias: true. Até 120 pontos (truncado). Somente Admin/Master; cliente recebe 403. Obra inexistente = 404; obra sem etapas = 200 com pontos vazios")
.Produces<CurvaSResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

// Rentabilidade da obra: custo real e margem, exclusivos do admin (SPEC secao 6 item 10; regra 7 do CLAUDE.md). Sem parametros de
// query. Ordem: obra 404 -> acesso 403 -> consultas presas a obra_id. DTO proprio, sem ligacao com os DTOs do cliente.
app.MapGet("/obras/{obraId:guid}/rentabilidade", async (Guid obraId, RentabilidadeService rentabilidadeService, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken cancellationToken) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var rentabilidade = await rentabilidadeService.GetAsync(obraId, cancellationToken);
    return rentabilidade is null ? Results.NotFound() : Results.Ok(rentabilidade);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetRentabilidade")
.WithTags("Rentabilidade")
.WithSummary("Rentabilidade da obra")
.WithDescription("Receita (contratado, medido, faturado, recebido), custo real total e por categoria, margem (real e de caixa), projeção no término e série mensal receita x custo. FÓRMULAS PROVISÓRIAS (formulasProvisorias: true). Somente Admin/Master; cliente recebe 403. Obra inexistente = 404")
.Produces<RentabilidadeResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

// KPIs da obra (SPEC secao 6 item 19: SPI/CPI): custo real, exclusivos do admin (regra 7 do CLAUDE.md). Sem parametros de query.
// Ordem: obra 404 -> acesso 403 -> leituras presas a obra_id -> calculo puro. DTO proprio, sem ligacao com os DTOs do cliente.
app.MapGet("/obras/{obraId:guid}/kpis", async (Guid obraId, KpisService kpisService, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken cancellationToken) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var kpis = await kpisService.GetAsync(obraId, cancellationToken);
    return kpis is null ? Results.NotFound() : Results.Ok(kpis);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetKpis")
.WithTags("KPIs")
.WithSummary("KPIs da obra")
.WithDescription("Prazo (avanço planejado x real, SPI, fim projetado e desvio em dias) e custo (valor agregado, custo real, CPI, desvio) mais série mensal de até 120 pontos. A evolução do passado é ESTIMADA (sem histórico de avanço): formulasProvisorias: true. Indicadores de qualidade não existem. Somente Admin/Master; cliente recebe 403. Obra inexistente = 404")
.Produces<KpisResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

// Comparativo entre obras: sem obraId na rota, o acesso e so pela politica AdminOrMaster (ObraAccessService hoje libera
// toda obra a Admin/Master). Filtros no SQL; teto de obras com `truncado`.
app.MapGet("/dashboard/comparativo", async (string? status, string? busca, DashboardAdminService dashboardService, CancellationToken cancellationToken) =>
{
    var errors = new Dictionary<string, string[]>();

    KhazObras.Domain.Enums.ObraStatus? statusFiltro = null;
    if (!string.IsNullOrWhiteSpace(status))
    {
        if (DashboardAdminService.TryParseStatus(status, out var parsed))
        {
            statusFiltro = parsed;
        }
        else
        {
            errors["status"] = ["O status deve ser em_andamento, concluida ou pausada."];
        }
    }

    if (busca is not null && busca.Trim().Length > DashboardAdminService.BuscaMaxima)
    {
        errors["busca"] = ["A busca aceita no maximo 150 caracteres."];
    }

    if (errors.Count > 0)
    {
        return Results.ValidationProblem(errors);
    }

    return Results.Ok(await dashboardService.GetComparativoAsync(statusFiltro, busca, cancellationToken));
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetDashboardComparativo")
.WithTags("Dashboard admin")
.WithSummary("Comparativo entre obras")
.WithDescription("Uma linha por obra (valores, custo real, margem %, avanço real x planejado, SPI, CPI, dias restantes), ordenada por nome. Filtros opcionais: status (em_andamento, concluida, pausada; outro valor = 400) e busca (nome, texto literal, até 150). Até 200 obras; acima disso truncado = true. FÓRMULAS PROVISÓRIAS. Somente Admin/Master")
.Produces<ComparativoResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem();

app.MapGet("/contratos/{id:guid}", async (Guid id, ContratoService contratoService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await contratoService.ResolveContratoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await contratoService.GetDetalheByIdAndObraAsync(id, obraId.Value);
    if (result is null)
    {
        return Results.NotFound();
    }

    return accessService.IsAdminOrMaster(principal)
        ? Results.Ok(result)
        : Results.Ok(ContratoService.ToClienteView(result));
})
.RequireAuthorization()
.WithName("GetContratoById")
.WithDescription("Retorna o contrato com seus pagamentos (data mais recente primeiro; cliente: visão reduzida)");

app.MapPost("/contratos/{id:guid}/pagamentos", async (Guid id, CreatePagamentoRequest request, IValidator<CreatePagamentoRequest> validator, ContratoService contratoService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await contratoService.ResolveContratoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var created = await contratoService.CreatePagamentoAsync(id, obraId.Value, request, userId);

    if (created.Status == PagamentoCreateStatus.ContratoNaoEncontrado)
    {
        return Results.NotFound();
    }

    if (created.Status == PagamentoCreateStatus.MedicaoInvalida)
    {
        // Mesma mensagem para medição inexistente, de outra obra ou sem NF emitida (não revela outra obra).
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["ReferenteMedicaoId"] = ["A medicao informada deve ser desta obra e ter nota fiscal emitida."]
        });
    }

    return Results.Created($"/contratos/{id}", created.Pagamento);
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreatePagamento")
.WithDescription("Registra pagamento recebido no contrato (Admin/Master). Medição vinculada, se enviada, precisa ser da mesma obra e estar com NF emitida (400). Não limita a soma ao valor contratado");

app.MapPost("/financeiro/lancamentos", async (CreateFinanceiroLancamentoRequest request, IValidator<CreateFinanceiroLancamentoRequest> validator, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Acesso a obra ANTES de validar o corpo (padrao: 403 nao depende do conteudo enviado).
    try
    {
        await accessService.EnsureAccessAsync(principal, request.ObraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var created = await financeiroService.CreateAsync(request, userId);
    if (created.Status == FinanceiroCreateStatus.ObraNaoEncontrada)
    {
        return Results.NotFound();
    }

    return Results.Created($"/financeiro/lancamentos/{created.Lancamento!.Id}", created.Lancamento);
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateFinanceiroLancamento")
.WithDescription("Cria lançamento financeiro em uma obra (Admin/Master). Nasce oculto para o cliente (visivelCliente=false, salvo se enviado). Obra inexistente = 404");

app.MapGet("/financeiro/categorias", () => Results.Ok(FinanceiroCategorias.Todas))
.RequireAuthorization("AdminOrMaster")
.WithName("GetFinanceiroCategorias")
.WithDescription("Categorias aceitas em um lançamento (valor snake_case para POST/PUT + rótulo para o select). Somente Admin/Master");

app.MapGet("/financeiro/lancamentos/{id:guid}", async (Guid id, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await financeiroService.ResolveLancamentoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (accessService.IsAdminOrMaster(principal))
    {
        var result = await financeiroService.GetByIdAndObraAsync(id, obraId.Value);
        return result is null ? Results.NotFound() : Results.Ok(result);
    }

    // Cliente: id + obra + visibilidade filtrados no SQL; oculto = 404; DTO sem campos internos.
    var clienteView = await financeiroService.GetParaClienteByIdAndObraAsync(id, obraId.Value);
    return clienteView is null ? Results.NotFound() : Results.Ok(clienteView);
})
.RequireAuthorization()
.WithName("GetFinanceiroLancamentoById")
.WithDescription("Retorna um lançamento financeiro (cliente: somente os liberados, em visão reduzida)");

app.MapGet("/obras/{obraId:guid}/financeiro/lancamentos", async (Guid obraId, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal, int pageIndex = 0, int pageSize = 20, string? visivelCliente = null, string? categoria = null, string? competencia = null) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (pageIndex < 0 || pageSize < 1 || pageSize > 100)
    {
        return Results.BadRequest(new { message = "pageIndex deve ser >= 0 e pageSize deve estar entre 1 e 100." });
    }

    if (accessService.IsAdminOrMaster(principal))
    {
        // Filtros opcionais (so Admin/Master): visivelCliente=true|false, categoria, competencia=yyyy-MM. Todos no SQL.
        if (!FinanceiroService.TryParseFiltro(visivelCliente, categoria, competencia, out var filtro, out var erroFiltro))
        {
            return Results.BadRequest(new { message = erroFiltro });
        }

        var adminResult = await financeiroService.GetPagedByObraIdAsync(obraId, pageIndex, pageSize, filtro);
        return Results.Ok(adminResult);
    }

    // Cliente: filtro por visibilidade aplicado no SQL; DTO sem campos internos; filtros da query sao ignorados.
    var clienteResult = await financeiroService.GetPagedParaClienteByObraIdAsync(obraId, pageIndex, pageSize);
    return Results.Ok(clienteResult);
})
.RequireAuthorization()
.WithName("GetFinanceiroLancamentosByObra")
.WithDescription("Lista lançamentos financeiros de uma obra (paginado, mais recente primeiro). Admin/Master: todos, DTO completo, filtros opcionais visivelCliente/categoria/competencia. Cliente: somente os liberados, em visão reduzida");

app.MapGet("/obras/{obraId:guid}/financeiro/resumo", async (Guid obraId, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // Custo real da obra: so Admin/Master (a policy barra o cliente antes do handler).
    var result = await financeiroService.GetResumoAsync(obraId);
    return Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetFinanceiroResumoByObra")
.WithDescription("Resumo do financeiro da obra: total lançado, liberado ao cliente e não liberado, com quantidades (SQL agregado). Contém custo real: somente Admin/Master");

app.MapPut("/financeiro/lancamentos/{id:guid}", async (Guid id, UpdateFinanceiroLancamentoRequest request, IValidator<UpdateFinanceiroLancamentoRequest> validator, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await financeiroService.ResolveLancamentoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await financeiroService.UpdateAsync(id, obraId.Value, request, userId);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateFinanceiroLancamento")
.WithDescription("Edita um lançamento (categoria, descrição, valor, datas e, opcionalmente, visivelCliente); a obra não muda. Somente Admin/Master; audita lancamento_editado");

app.MapDelete("/financeiro/lancamentos/{id:guid}", async (Guid id, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal, ILogger<Program> logger) =>
{
    var obraId = await financeiroService.ResolveLancamentoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await financeiroService.DeleteAsync(id, obraId.Value, userId);
    if (result is null)
    {
        return Results.NotFound();
    }

    if (result.FalhasNoStorage > 0)
    {
        logger.LogWarning("Lancamento {LancamentoId} excluido, mas {Falhas} arquivo(s) nao foram removidos do storage", id, result.FalhasNoStorage);
    }

    return Results.NoContent();
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteFinanceiroLancamento")
.WithDescription("Exclui um lançamento e seus anexos (banco e R2). Exclusão definitiva, sem lixeira. Somente Admin/Master; audita lancamento_excluido");

app.MapPatch("/financeiro/lancamentos/{id:guid}/visibilidade", async (Guid id, UpdateVisibilidadeLancamentoRequest request, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await financeiroService.ResolveLancamentoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await financeiroService.SetVisibilidadeClienteAsync(id, obraId.Value, request.VisivelCliente, userId);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateFinanceiroLancamentoVisibilidade")
.WithDescription("Libera ou oculta um lançamento financeiro para o cliente da obra (Admin/Master); audita lancamento_visibilidade_alterada");

app.MapPatch("/obras/{obraId:guid}/financeiro/lancamentos/visibilidade", async (Guid obraId, UpdateVisibilidadeLoteRequest request, IValidator<UpdateVisibilidadeLoteRequest> validator, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await financeiroService.SetVisibilidadeLoteAsync(obraId, request.Ids, request.VisivelCliente, userId);
    if (result is null)
    {
        // Mesma resposta para id inexistente e id de outra obra (nao confirma que o registro existe em outro lugar).
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["Ids"] = ["Um ou mais lancamentos informados nao pertencem a esta obra."]
        });
    }

    return Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateFinanceiroLancamentosVisibilidadeLote")
.WithDescription("Libera ou oculta vários lançamentos da obra de uma vez (máx. 200 ids; tudo-ou-nada: id de outra obra = 400 sem alterar nada). Somente Admin/Master; audita um registro por lançamento alterado");

app.MapPost("/financeiro/lancamentos/{id:guid}/anexos", async (Guid id, IFormFile file, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await financeiroService.ResolveLancamentoAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (!KhazObras.Api.Validation.FileUploadValidator.IsValid(file, out var validationError))
    {
        return Results.BadRequest(new { message = validationError });
    }

    using var stream = file.OpenReadStream();
    var result = await financeiroService.UploadAnexoAsync(id, obraId.Value, stream, file.FileName, file.ContentType, file.Length);

    return result.Status switch
    {
        AnexoUploadStatus.Created => Results.Created($"/financeiro/anexos/{result.Anexo!.Id}", result.Anexo),
        AnexoUploadStatus.LimiteExcedido => Results.BadRequest(new { message = $"Cada lancamento aceita no maximo {FinanceiroService.MaxAnexosPorLancamento} anexos." }),
        AnexoUploadStatus.NomeArquivoInvalido => Results.BadRequest(new { message = $"O nome do arquivo deve ter de 1 a {FinanceiroService.MaxNomeArquivo} caracteres." }),
        _ => Results.NotFound()
    };
})
.DisableAntiforgery()
.RequireAuthorization("AdminOrMaster")
.WithName("UploadFinanceiroAnexo")
.WithDescription("Anexa arquivo a um lançamento financeiro (máx 10MB, validado por magic bytes; no máximo 10 anexos por lançamento, 400 ao exceder). Somente Admin/Master");

app.MapDelete("/financeiro/anexos/{anexoId:guid}", async (Guid anexoId, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal, ILogger<Program> logger) =>
{
    var obraId = await financeiroService.ResolveAnexoAsync(anexoId);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await financeiroService.DeleteAnexoAsync(anexoId, obraId.Value, userId);
    if (result is null)
    {
        return Results.NotFound();
    }

    if (result.FalhasNoStorage > 0)
    {
        logger.LogWarning("Anexo {AnexoId} removido do banco, mas o arquivo nao foi removido do storage", anexoId);
    }

    return Results.NoContent();
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteFinanceiroAnexo")
.WithDescription("Remove um anexo de lançamento (banco e R2). Somente Admin/Master; audita lancamento_anexo_removido");

app.MapGet("/financeiro/anexos/{anexoId:guid}/download", async (Guid anexoId, FinanceiroService financeiroService, ObraAccessService accessService, ClaimsPrincipal principal, HttpContext httpContext) =>
{
    var obraId = await financeiroService.ResolveAnexoAsync(anexoId);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // Cliente so baixa comprovante de lancamento liberado da propria obra: o filtro (anexo + obra + visibilidade)
    // e feito no SQL; lancamento oculto = 404. So depois disso o arquivo e lido do R2.
    var somenteVisiveisCliente = !accessService.IsAdminOrMaster(principal);
    var result = await financeiroService.DownloadAnexoAsync(anexoId, obraId.Value, somenteVisiveisCliente);
    if (result is null)
    {
        return Results.NotFound();
    }

    var (content, fileName, contentType) = result.Value;
    httpContext.Response.Headers["X-Content-Type-Options"] = "nosniff";
    return Results.File(content, contentType ?? "application/octet-stream", fileName);
})
.RequireAuthorization()
.WithName("DownloadFinanceiroAnexo")
.WithDescription("Baixa anexo de um lançamento financeiro (cliente: somente de lançamentos liberados da própria obra)");

app.MapGet("/relatorios-fotograficos/{id:guid}", async (Guid id, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Padrao: resolve so o obra_id -> acesso -> leitura presa a obra (WHERE id AND obra_id).
    var obraId = await service.ResolveRelatorioAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await service.GetByIdAndObraAsync(id, obraId.Value);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetRelatorioFotograficoById")
.WithDescription("Retorna detalhes de um relatório fotográfico (fotos em ordem estável, sem chave do bucket)");

app.MapPost("/relatorios-fotograficos", async (CreateRelatorioFotograficoRequest request, IValidator<CreateRelatorioFotograficoRequest> validator, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Acesso a obra ANTES de validar o corpo (padrao: 403 nao depende do conteudo enviado).
    try
    {
        await accessService.EnsureAccessAsync(principal, request.ObraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var created = await service.CreateAsync(request, actorId);
    return created.Status switch
    {
        RelatorioCreateStatus.Created => Results.Created($"/relatorios-fotograficos/{created.Relatorio!.Id}", created.Relatorio),
        RelatorioCreateStatus.ObraNaoEncontrada => Results.NotFound(),
        // Mesma resposta para etapa inexistente e etapa de outra obra (nao confirma que ela existe em outro lugar).
        _ => Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["EtapaId"] = ["A etapa informada deve ser desta obra."]
        })
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateRelatorioFotografico")
.WithDescription("Cria relatório fotográfico (mensal ou etapa) em uma obra (Admin/Master). Etapa informada precisa ser da mesma obra (400); obra inexistente = 404");

app.MapPut("/relatorios-fotograficos/{id:guid}", async (Guid id, UpdateRelatorioFotograficoRequest request, IValidator<UpdateRelatorioFotograficoRequest> validator, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await service.ResolveRelatorioAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateAsync(id, obraId.Value, request, userId);
    return result.Status switch
    {
        RelatorioUpdateStatus.Updated => Results.Ok(result.Relatorio),
        RelatorioUpdateStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["EtapaId"] = ["A etapa informada deve ser desta obra."]
        })
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateRelatorioFotografico")
.WithDescription("Edita tipo, etapa, título e competência de um relatório fotográfico; a obra não muda. Somente Admin/Master; audita relatorio_fotografico_editado");

app.MapDelete("/relatorios-fotograficos/{id:guid}", async (Guid id, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal, ILogger<Program> logger) =>
{
    var obraId = await service.ResolveRelatorioAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.DeleteAsync(id, obraId.Value, userId);
    if (result is null)
    {
        return Results.NotFound();
    }

    if (result.FalhasNoStorage > 0)
    {
        logger.LogWarning("Relatorio fotografico {RelatorioId} excluido, mas {Falhas} arquivo(s) nao foram removidos do storage", id, result.FalhasNoStorage);
    }

    return Results.NoContent();
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteRelatorioFotografico")
.WithDescription("Exclui um relatório fotográfico e suas fotos (banco e R2). Exclusão definitiva, sem lixeira. Somente Admin/Master; audita relatorio_fotografico_excluido");

app.MapGet("/obras/{obraId:guid}/relatorios-fotograficos", async (Guid obraId, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await service.GetByObraIdAsync(obraId);
    return Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetRelatoriosFotograficosByObra")
.WithDescription("Lista relatórios fotográficos de uma obra");

app.MapPost("/relatorios-fotograficos/{id:guid}/fotos", async (Guid id, IFormFile file, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal, DateOnly? dataFoto, string? descricao, int? ordem = null) =>
{
    // Padrao: resolve so o obra_id (sem carregar fotos) -> acesso -> validacoes -> R2.
    var obraId = await service.ResolveRelatorioAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (!KhazObras.Api.Validation.FileUploadValidator.IsValid(file, out var validationError))
    {
        return Results.BadRequest(new { message = validationError });
    }

    // O validador generico aceita PDF/Office; foto aceita apenas imagem (extensao + content-type).
    var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
    if (!FotoRegras.IsImagem(extension, file.ContentType))
    {
        return Results.BadRequest(new { message = "Foto deve ser uma imagem (jpg, jpeg, png, webp ou gif)." });
    }

    // descricao <= 255, dataFoto entre 2000-01-01 e amanha, ordem >= 0 (antes de qualquer envio ao R2).
    var erros = FotoRegras.Erros(descricao, dataFoto, ordem);
    if (erros.Count > 0)
    {
        return Results.BadRequest(new { message = string.Join(" ", erros.Values.SelectMany(mensagens => mensagens)) });
    }

    using var stream = file.OpenReadStream();
    var result = await service.UploadFotoAsync(id, obraId.Value, stream, file.FileName, file.ContentType, dataFoto, descricao, ordem);

    return result.Status switch
    {
        FotoUploadStatus.Created => Results.Created($"/fotos/{result.Foto!.Id}", result.Foto),
        FotoUploadStatus.LimiteExcedido => Results.BadRequest(new { message = $"Cada relatorio aceita no maximo {FotoRegras.MaxFotosPorRelatorio} fotos." }),
        FotoUploadStatus.NomeArquivoInvalido => Results.BadRequest(new { message = $"O nome do arquivo deve ter de 1 a {FotoRegras.MaxNomeArquivo} caracteres." }),
        _ => Results.NotFound()
    };
})
.DisableAntiforgery()
.RequireAuthorization("AdminOrMaster")
.WithName("UploadFoto")
.WithDescription("Adiciona foto (jpg/jpeg/png/webp/gif, máx 10MB, magic bytes) a um relatório fotográfico; no máximo 100 fotos por relatório (400 ao exceder). dataFoto, descricao e ordem na query string; sem ordem, a foto vai para o fim. Somente Admin/Master");

app.MapPatch("/relatorios-fotograficos/{id:guid}/fotos/ordem", async (Guid id, ReordenarFotosRequest request, IValidator<ReordenarFotosRequest> validator, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await service.ResolveRelatorioAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.ReordenarFotosAsync(id, obraId.Value, request, userId);
    if (result is null)
    {
        // Mesma resposta para id inexistente e id de outra obra/relatorio (nao confirma que o registro existe em outro lugar).
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["Fotos"] = ["Uma ou mais fotos informadas nao pertencem a este relatorio."]
        });
    }

    return Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("ReordenarFotos")
.WithDescription("Reordena fotos de um relatório em lote (máx. 200; tudo-ou-nada: foto de outro relatório/obra = 400 sem alterar nada). Somente Admin/Master; audita fotos_reordenadas");

app.MapPatch("/fotos/{fotoId:guid}", async (Guid fotoId, System.Text.Json.JsonElement body, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await service.ResolveFotoAsync(fotoId);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (!UpdateFotoRequestParser.TryParse(body, out var request, out var erros))
    {
        return Results.ValidationProblem(erros);
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateFotoAsync(fotoId, obraId.Value, request, userId);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateFoto")
.WithDescription("Altera descrição, data e/ou ordem de uma foto (PATCH parcial: só os campos enviados; null limpa descrição/data). Somente Admin/Master; audita foto_editada");

app.MapDelete("/fotos/{fotoId:guid}", async (Guid fotoId, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal, ILogger<Program> logger) =>
{
    var obraId = await service.ResolveFotoAsync(fotoId);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.DeleteFotoAsync(fotoId, obraId.Value, userId);
    if (result is null)
    {
        return Results.NotFound();
    }

    if (result.FalhasNoStorage > 0)
    {
        logger.LogWarning("Foto {FotoId} removida do banco, mas o arquivo nao foi removido do storage", fotoId);
    }

    return Results.NoContent();
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteFoto")
.WithDescription("Remove uma foto (banco e R2). Somente Admin/Master; audita foto_removida");

app.MapGet("/fotos/{fotoId:guid}/arquivo", async (Guid fotoId, RelatorioFotograficoService service, ObraAccessService accessService, ClaimsPrincipal principal, HttpContext httpContext) =>
{
    var obraId = await service.ResolveFotoAsync(fotoId);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await service.DownloadFotoAsync(fotoId, obraId.Value);
    if (result is null)
    {
        return Results.NotFound();
    }

    var (content, fileName, contentType) = result.Value;
    httpContext.Response.Headers["X-Content-Type-Options"] = "nosniff";
    return Results.File(content, contentType, fileName);
})
.RequireAuthorization()
.WithName("DownloadFoto")
.WithDescription("Baixa o arquivo de uma foto de relatório fotográfico (cliente: somente da própria obra)");

app.MapPost("/relatorios-mensais", async (CreateRelatorioMensalRequest request, IValidator<CreateRelatorioMensalRequest> validator, RelatorioMensalService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Padrao: acesso a obra ANTES de validar o corpo (403 nao depende do conteudo enviado).
    try
    {
        await accessService.EnsureAccessAsync(principal, request.ObraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.CreateAsync(request, userId);
    return result.Status switch
    {
        RelatorioMensalWriteStatus.Ok => Results.Created($"/relatorios-mensais/{result.Relatorio!.Id}", result.Relatorio),
        RelatorioMensalWriteStatus.ObraNaoEncontrada => Results.NotFound(),
        _ => Results.Conflict(new { message = "Ja existe um relatorio desta obra para a competencia informada." })
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateRelatorioMensal")
.WithDescription("Cria relatório mensal em rascunho (competência vira o dia 1 do mês; conteúdo até 20000 caracteres, texto puro). Obra inexistente = 404; mês repetido = 409. Somente Admin/Master; audita relatorio_mensal_criado");

app.MapGet("/relatorios-mensais/{id:guid}", async (Guid id, RelatorioMensalService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Padrao: resolve so o obra_id -> acesso -> leitura presa a obra (e, para o cliente, so published) no SQL.
    var obraId = await service.ResolveAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (!accessService.IsAdminOrMaster(principal))
    {
        // Cliente: só publicados e sem ids internos (rascunho = 404).
        var visaoCliente = await service.GetPublishedByIdForClientAsync(id, obraId.Value);
        return visaoCliente is null ? Results.NotFound() : Results.Ok(visaoCliente);
    }

    var result = await service.GetByIdAndObraAsync(id, obraId.Value);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetRelatorioMensalById")
.WithDescription("Retorna detalhes de um relatório mensal (cliente: só publicado, sem ids internos)");

app.MapGet("/obras/{obraId:guid}/relatorios-mensais", async (Guid obraId, RelatorioMensalService service, ObraAccessService accessService, ClaimsPrincipal principal, bool onlyPublished = false) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (!accessService.IsAdminOrMaster(principal))
    {
        // Cliente: ignora onlyPublished, sempre só publicados e sem ids internos.
        return Results.Ok(await service.GetPublishedByObraIdForClientAsync(obraId));
    }

    var result = await service.GetByObraIdAsync(obraId, onlyPublished);
    return Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetRelatoriosMensaisByObra")
.WithDescription("Lista relatórios mensais de uma obra, competência mais nova primeiro (Admin/Master: todos, filtrável por onlyPublished; cliente: só publicados)");

app.MapPut("/relatorios-mensais/{id:guid}", async (Guid id, UpdateRelatorioMensalRequest request, IValidator<UpdateRelatorioMensalRequest> validator, RelatorioMensalService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Padrao: resolve so o obra_id -> acesso -> corpo (400) -> 409 (publicado / mês repetido) -> UPDATE preso a obra e a draft.
    var obraId = await service.ResolveAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateAsync(id, obraId.Value, request, userId);
    return result.Status switch
    {
        RelatorioMensalWriteStatus.Ok => Results.Ok(result.Relatorio),
        RelatorioMensalWriteStatus.NaoEncontrado => Results.NotFound(),
        RelatorioMensalWriteStatus.CompetenciaDuplicada => Results.Conflict(new { message = "Ja existe um relatorio desta obra para a competencia informada." }),
        _ => Results.Conflict(new { message = "Relatorio publicado nao pode ser editado." })
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateRelatorioMensal")
.WithDescription("Edita competência e conteúdo de um relatório em rascunho (publicado = 409; mês já usado = 409). Somente Admin/Master; audita relatorio_mensal_editado");

app.MapDelete("/relatorios-mensais/{id:guid}", async (Guid id, RelatorioMensalService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await service.ResolveAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var status = await service.DeleteAsync(id, obraId.Value, userId);
    return status switch
    {
        RelatorioMensalWriteStatus.Ok => Results.NoContent(),
        RelatorioMensalWriteStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.Conflict(new { message = "Relatorio publicado nao pode ser excluido." })
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteRelatorioMensal")
.WithDescription("Exclui um relatório em rascunho (definitivo, sem lixeira; publicado = 409). Somente Admin/Master; audita relatorio_mensal_excluido");

app.MapPost("/relatorios-mensais/{id:guid}/publish", async (Guid id, RelatorioMensalService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await service.ResolveAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.PublishAsync(id, obraId.Value, userId);
    return result.Status switch
    {
        RelatorioMensalWriteStatus.Ok => Results.Ok(result.Relatorio),
        RelatorioMensalWriteStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.Conflict(new { message = "Relatorio ja esta publicado." })
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("PublishRelatorioMensal")
.WithDescription("Publica relatório mensal (transição: draft → published; já publicado = 409). Somente Admin/Master; audita relatorio_mensal_publicado");

app.MapGet("/relatorios-mensais/{id:guid}/historico", async (Guid id, RelatorioMensalService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    var obraId = await service.ResolveAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var historico = await service.GetHistoricoAsync(id, obraId.Value);
    return historico is null ? Results.NotFound() : Results.Ok(historico);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetRelatorioMensalHistorico")
.WithDescription("Histórico de um relatório (criado, editado, publicado: quem e quando, sem o texto), do mais novo para o mais antigo. Somente Admin/Master");

app.MapPost("/obras/{obraId:guid}/projetos", async (Guid obraId, IFormFile file, ProjetoDocumentoService service, ObraAccessService accessService, ClaimsPrincipal principal, Guid? etapaId, string? tipoDocumento) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // Unico ponto que aceita .dwg (AutoCAD): extensao + MIME de AutoCAD/octet-stream + cabecalho "AC10xx".
    if (!KhazObras.Api.Validation.FileUploadValidator.IsValidProjeto(file, out var validationError))
    {
        return Results.BadRequest(new { message = validationError });
    }

    // Obra existe (404), limite, etapa da obra, nome, tipo e extensao: tudo no service, ANTES do R2.
    using var stream = file.OpenReadStream();
    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UploadAsync(obraId, etapaId, stream, file.FileName, file.ContentType, tipoDocumento, userId);

    return result.Status switch
    {
        ProjetoUploadStatus.Created => Results.Created($"/projetos/{result.Documento!.Id}", result.Documento),
        ProjetoUploadStatus.ObraNaoEncontrada => Results.NotFound(),
        ProjetoUploadStatus.LimiteExcedido => Results.BadRequest(new { message = $"Cada obra aceita no maximo {ProjetoRegras.MaxDocumentosPorObra} documentos de projeto." }),
        // Mesma resposta para etapa inexistente e etapa de outra obra (nao confirma que ela existe em outro lugar).
        ProjetoUploadStatus.EtapaInvalida => Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["EtapaId"] = ["A etapa informada deve ser desta obra."]
        }),
        ProjetoUploadStatus.NomeArquivoInvalido => Results.BadRequest(new { message = $"O nome do arquivo deve ter de 1 a {ProjetoRegras.MaxNomeArquivo} caracteres, sem barras nem caracteres de controle." }),
        ProjetoUploadStatus.TipoDocumentoInvalido => Results.BadRequest(new { message = $"O tipo do documento deve ter no maximo {ProjetoRegras.MaxTipoDocumento} caracteres, sem caracteres de controle." }),
        _ => Results.BadRequest(new { message = "Documento de projeto deve ser PDF, imagem (jpg, jpeg, png, webp, gif), Word (doc, docx), Excel (xls, xlsx) ou AutoCAD (dwg)." })
    };
})
.DisableAntiforgery()
.RequireAuthorization("AdminOrMaster")
.WithName("UploadProjetoDocumento")
.WithDescription("Anexa documento de projeto a uma obra (pdf, imagem, doc/docx, xls/xlsx, dwg; máx 10MB, validado por magic bytes; máx 200 por obra). etapaId e tipoDocumento na query string. Somente Admin/Master; audita projeto_enviado");

app.MapPut("/projetos/{id:guid}", async (Guid id, UpdateProjetoDocumentoRequest request, IValidator<UpdateProjetoDocumentoRequest> validator, ProjetoDocumentoService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Padrao: resolve so o obra_id -> acesso -> corpo (400) -> UPDATE preso a obra.
    var obraId = await service.ResolveAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateAsync(id, obraId.Value, request, userId);
    return result.Status switch
    {
        ProjetoUpdateStatus.Updated => Results.Ok(result.Documento),
        ProjetoUpdateStatus.NaoEncontrado => Results.NotFound(),
        ProjetoUpdateStatus.NomeInvalido => Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["Nome"] = ["O nome deve ser valido e manter a extensao do arquivo."]
        }),
        _ => Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["EtapaId"] = ["A etapa informada deve ser desta obra."]
        })
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateProjetoDocumento")
.WithDescription("Edita nome, tipoDocumento e etapa de um documento de projeto (o arquivo e a obra não mudam; null limpa tipo e etapa). Somente Admin/Master; audita projeto_editado");

app.MapDelete("/projetos/{id:guid}", async (Guid id, ProjetoDocumentoService service, ObraAccessService accessService, ClaimsPrincipal principal, ILogger<Program> logger) =>
{
    var obraId = await service.ResolveAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.DeleteAsync(id, obraId.Value, userId);
    if (result is null)
    {
        return Results.NotFound();
    }

    if (result.FalhasNoStorage > 0)
    {
        logger.LogWarning("Documento de projeto {DocumentoId} excluido, mas o arquivo nao foi removido do storage", id);
    }

    return Results.NoContent();
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteProjetoDocumento")
.WithDescription("Exclui um documento de projeto (banco e R2). Exclusão definitiva, sem lixeira. Somente Admin/Master; audita projeto_excluido");

app.MapGet("/projetos/{id:guid}/download", async (Guid id, ProjetoDocumentoService service, ObraAccessService accessService, ClaimsPrincipal principal, HttpContext httpContext) =>
{
    var obraId = await service.ResolveAsync(id);
    if (obraId is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId.Value);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // So depois de todas as checagens o arquivo e lido do R2.
    var result = await service.DownloadAsync(id, obraId.Value);
    if (result is null)
    {
        return Results.NotFound();
    }

    var (content, fileName, contentType) = result.Value;
    httpContext.Response.Headers["X-Content-Type-Options"] = "nosniff";
    return Results.File(content, contentType, fileName);
})
.RequireAuthorization()
.WithName("DownloadProjetoDocumento")
.WithDescription("Baixa documento/projeto (Admin/Master ou cliente vinculado a obra)");

app.MapGet("/obras/{obraId:guid}/projetos", async (Guid obraId, ProjetoDocumentoService service, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await service.GetByObraIdAsync(obraId);
    return Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetProjetosByObra")
.WithDescription("Lista documentos/projetos de uma obra");

// Fornecedores: cadastro global (sem escopo de obra, entao sem ObraAccessService). Tudo AdminOrMaster.
app.MapPost("/fornecedores", async (CreateFornecedorRequest request, IValidator<CreateFornecedorRequest> validator, FornecedorService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.CreateAsync(request, actorId, ct);
    return result.Status switch
    {
        FornecedorStatus.AtorInexistente => Results.Unauthorized(),
        FornecedorStatus.DocumentoDuplicado => Results.Conflict(new { message = "Já existe um fornecedor com este CNPJ/CPF." }),
        _ => Results.Created($"/fornecedores/{result.Fornecedor!.Id}", result.Fornecedor)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateFornecedor")
.WithTags("Fornecedores")
.WithSummary("Cadastrar fornecedor")
.WithDescription("Cadastra fornecedor (ativo por padrão). CNPJ/CPF repetido em outro fornecedor = 409. Audita fornecedor_criado. Token de usuário inexistente = 401")
.Produces<FornecedorResponse>(StatusCodes.Status201Created)
.ProducesValidationProblem()
.Produces(StatusCodes.Status409Conflict);

app.MapGet("/fornecedores/{id:guid}", async (Guid id, FornecedorService service, CancellationToken ct) =>
{
    var result = await service.GetByIdAsync(id, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetFornecedorById")
.WithTags("Fornecedores")
.WithSummary("Detalhar fornecedor")
.WithDescription("Retorna um fornecedor. Inexistente = 404")
.Produces<FornecedorResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

app.MapGet("/fornecedores", async (string? busca, bool? ativo, string? categoria, FornecedorService service, CancellationToken ct) =>
{
    var errors = new Dictionary<string, string[]>();
    if (busca is not null && busca.Trim().Length > 150)
    {
        errors["busca"] = ["A busca aceita no maximo 150 caracteres."];
    }

    if (categoria is not null && categoria.Trim().Length > 100)
    {
        errors["categoria"] = ["A categoria aceita no maximo 100 caracteres."];
    }

    if (errors.Count > 0)
    {
        return Results.ValidationProblem(errors);
    }

    var result = await service.GetAllAsync(new FornecedorFiltro(busca, ativo, categoria), ct);
    return Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetFornecedores")
.WithTags("Fornecedores")
.WithSummary("Listar fornecedores")
.WithDescription("Lista simples (sem paginação) ordenada por nome. Filtros opcionais: busca (nome, contato ou CNPJ/CPF, texto literal), ativo (true/false) e categoria (igual, sem diferenciar caixa)")
.Produces<IReadOnlyList<FornecedorResponse>>(StatusCodes.Status200OK)
.ProducesValidationProblem();

app.MapPut("/fornecedores/{id:guid}", async (Guid id, UpdateFornecedorRequest request, IValidator<UpdateFornecedorRequest> validator, FornecedorService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    // Padrao do projeto: 404 (recurso) -> corpo (400) -> duplicidade (409) -> escrita.
    if (!await service.ExisteAsync(id, ct))
    {
        return Results.NotFound();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateAsync(id, request, actorId, ct);
    return result.Status switch
    {
        FornecedorStatus.AtorInexistente => Results.Unauthorized(),
        FornecedorStatus.NaoEncontrado => Results.NotFound(),
        FornecedorStatus.DocumentoDuplicado => Results.Conflict(new { message = "Já existe outro fornecedor com este CNPJ/CPF." }),
        _ => Results.Ok(result.Fornecedor)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateFornecedor")
.WithTags("Fornecedores")
.WithSummary("Atualizar fornecedor")
.WithDescription("Substitui todos os campos (nome e ativo obrigatórios); é também a forma de ativar/desativar. Inexistente = 404 (antes do corpo). CNPJ/CPF de outro fornecedor = 409. Audita fornecedor_atualizado (+ fornecedor_ativado/desativado se o ativo mudou)")
.Produces<FornecedorResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound)
.Produces(StatusCodes.Status409Conflict);

app.MapDelete("/fornecedores/{id:guid}", async (Guid id, FornecedorService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.DeleteAsync(id, actorId, ct);
    return result.Status switch
    {
        FornecedorStatus.AtorInexistente => Results.Unauthorized(),
        FornecedorStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.NoContent()
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteFornecedor")
.WithTags("Fornecedores")
.WithSummary("Remover fornecedor")
.WithDescription("Exclusão definitiva (nenhuma tabela referencia fornecedores). Inexistente = 404. Audita fornecedor_removido")
.Produces(StatusCodes.Status204NoContent)
.Produces(StatusCodes.Status404NotFound);

// Prestadores: por obra (SPEC secao 9). Todas as rotas aninhadas na obra, AdminOrMaster, e na ordem:
// obra (404) -> ObraAccessService (403) -> recurso com AND obra_id (404) -> corpo (400) -> escrita.
// As rotas planas POST /prestadores e GET /prestadores/{id} (sem checagem de obra) foram removidas.
app.MapGet("/obras/{obraId:guid}/prestadores", async (Guid obraId, string? busca, PrestadorService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (busca is not null && busca.Trim().Length > 150)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["busca"] = ["A busca aceita no maximo 150 caracteres."]
        });
    }

    return Results.Ok(await service.GetByObraIdAsync(obraId, busca, ct));
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetPrestadoresByObra")
.WithTags("Prestadores")
.WithSummary("Listar prestadores da obra")
.WithDescription("Lista simples (sem paginação) ordenada por nome. Filtro opcional busca (nome ou função, texto literal). Obra inexistente = 404; sem acesso = 403. Somente Admin/Master")
.Produces<IReadOnlyList<PrestadorResponse>>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapGet("/obras/{obraId:guid}/prestadores/{id:guid}", async (Guid obraId, Guid id, PrestadorService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await service.GetByIdAsync(obraId, id, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetPrestadorById")
.WithTags("Prestadores")
.WithSummary("Detalhar prestador")
.WithDescription("Retorna um prestador da obra. Inexistente ou de outra obra = 404")
.Produces<PrestadorResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

app.MapPost("/obras/{obraId:guid}/prestadores", async (Guid obraId, CreatePrestadorRequest request, IValidator<CreatePrestadorRequest> validator, PrestadorService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.CreateAsync(obraId, request, actorId, ct);
    return result.Status switch
    {
        PrestadorStatus.AtorInexistente => Results.Unauthorized(),
        _ => Results.Created($"/obras/{obraId}/prestadores/{result.Prestador!.Id}", result.Prestador)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreatePrestador")
.WithTags("Prestadores")
.WithSummary("Cadastrar prestador na obra")
.WithDescription("Cadastra prestador (nome obrigatório; função e valor do contrato opcionais). Obra inexistente = 404; sem acesso = 403. Audita prestador_criado. Token de usuário inexistente = 401")
.Produces<PrestadorResponse>(StatusCodes.Status201Created)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapPut("/obras/{obraId:guid}/prestadores/{id:guid}", async (Guid obraId, Guid id, UpdatePrestadorRequest request, IValidator<UpdatePrestadorRequest> validator, PrestadorService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // Prestador (desta obra) 404 antes do corpo 400.
    if (!await service.ExisteAsync(obraId, id, ct))
    {
        return Results.NotFound();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateAsync(obraId, id, request, actorId, ct);
    return result.Status switch
    {
        PrestadorStatus.AtorInexistente => Results.Unauthorized(),
        PrestadorStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.Ok(result.Prestador)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdatePrestador")
.WithTags("Prestadores")
.WithSummary("Atualizar prestador")
.WithDescription("Substitui todos os campos (nome obrigatório; omitido vira null). Obra inexistente ou prestador inexistente/de outra obra = 404 (antes do corpo); sem acesso = 403. Audita prestador_atualizado")
.Produces<PrestadorResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapDelete("/obras/{obraId:guid}/prestadores/{id:guid}", async (Guid obraId, Guid id, PrestadorService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.DeleteAsync(obraId, id, actorId, ct);
    return result.Status switch
    {
        PrestadorStatus.AtorInexistente => Results.Unauthorized(),
        PrestadorStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.NoContent()
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeletePrestador")
.WithTags("Prestadores")
.WithSummary("Remover prestador")
.WithDescription("Exclusão definitiva (nenhuma tabela referencia prestadores). Obra inexistente ou prestador inexistente/de outra obra = 404; sem acesso = 403. Audita prestador_removido")
.Produces(StatusCodes.Status204NoContent)
.Produces(StatusCodes.Status404NotFound);

// Estoque: por obra (SPEC secoes 6 item 16 e 9). Todas as rotas aninhadas na obra, AdminOrMaster, e na ordem:
// obra (404) -> ObraAccessService (403) -> item DESTA obra (404) -> corpo (400) -> saldo/vinculos (409) -> escrita.
// As rotas planas POST /estoque/itens e POST /estoque/itens/{itemId}/movimentacoes (sem checagem de obra) foram removidas.
// Movimentacoes sao imutaveis: nao ha PUT nem DELETE.
app.MapGet("/obras/{obraId:guid}/estoque/itens", async (Guid obraId, string? busca, EstoqueService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    if (busca is not null && busca.Trim().Length > 150)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["busca"] = ["A busca aceita no maximo 150 caracteres."]
        });
    }

    return Results.Ok(await service.GetItensByObraIdAsync(obraId, busca, ct));
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetEstoqueItensByObra")
.WithTags("Estoque")
.WithSummary("Listar itens de estoque da obra")
.WithDescription("Lista simples (sem paginação) ordenada por nome. Filtro opcional busca (nome ou unidade, texto literal). Obra inexistente = 404; sem acesso = 403. Somente Admin/Master")
.Produces<IReadOnlyList<EstoqueItemResponse>>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapGet("/obras/{obraId:guid}/estoque/itens/{itemId:guid}", async (Guid obraId, Guid itemId, EstoqueService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await service.GetItemByIdAsync(obraId, itemId, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetEstoqueItemById")
.WithTags("Estoque")
.WithSummary("Detalhar item de estoque")
.WithDescription("Retorna um item da obra com o saldo atual. Inexistente ou de outra obra = 404")
.Produces<EstoqueItemResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

app.MapPost("/obras/{obraId:guid}/estoque/itens", async (Guid obraId, CreateEstoqueItemRequest request, IValidator<CreateEstoqueItemRequest> validator, EstoqueService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.CreateItemAsync(obraId, request, actorId, ct);
    return result.Status switch
    {
        EstoqueStatus.AtorInexistente => Results.Unauthorized(),
        _ => Results.Created($"/obras/{obraId}/estoque/itens/{result.Item!.Id}", result.Item)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateEstoqueItem")
.WithTags("Estoque")
.WithSummary("Cadastrar item de estoque na obra")
.WithDescription("Cadastra item (nome e unidade obrigatórios). O saldo começa em 0 e só muda por movimentação. Obra inexistente = 404; sem acesso = 403. Audita estoque_item_criado. Token de usuário inexistente = 401")
.Produces<EstoqueItemResponse>(StatusCodes.Status201Created)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapPut("/obras/{obraId:guid}/estoque/itens/{itemId:guid}", async (Guid obraId, Guid itemId, UpdateEstoqueItemRequest request, IValidator<UpdateEstoqueItemRequest> validator, EstoqueService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // Item (desta obra) 404 antes do corpo 400.
    if (!await service.ExisteAsync(obraId, itemId, ct))
    {
        return Results.NotFound();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateItemAsync(obraId, itemId, request, actorId, ct);
    return result.Status switch
    {
        EstoqueStatus.AtorInexistente => Results.Unauthorized(),
        EstoqueStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.Ok(result.Item)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateEstoqueItem")
.WithTags("Estoque")
.WithSummary("Atualizar item de estoque")
.WithDescription("Altera nome e unidade; nunca o saldo. Obra inexistente ou item inexistente/de outra obra = 404 (antes do corpo); sem acesso = 403. Audita estoque_item_atualizado")
.Produces<EstoqueItemResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapDelete("/obras/{obraId:guid}/estoque/itens/{itemId:guid}", async (Guid obraId, Guid itemId, EstoqueService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.DeleteItemAsync(obraId, itemId, actorId, ct);
    return result.Status switch
    {
        EstoqueStatus.AtorInexistente => Results.Unauthorized(),
        EstoqueStatus.NaoEncontrado => Results.NotFound(),
        EstoqueStatus.TemMovimentacoes => Results.Conflict(new { message = "Este item tem movimentações e não pode ser removido." }),
        _ => Results.NoContent()
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteEstoqueItem")
.WithTags("Estoque")
.WithSummary("Remover item de estoque")
.WithDescription("Só remove item sem movimentações (com movimentações = 409, para preservar o histórico). Obra inexistente ou item inexistente/de outra obra = 404; sem acesso = 403. Audita estoque_item_removido")
.Produces(StatusCodes.Status204NoContent)
.Produces(StatusCodes.Status404NotFound)
.Produces(StatusCodes.Status409Conflict);

app.MapGet("/obras/{obraId:guid}/estoque/itens/{itemId:guid}/movimentacoes", async (Guid obraId, Guid itemId, EstoqueService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await service.GetMovimentacoesAsync(obraId, itemId, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetEstoqueMovimentacoes")
.WithTags("Estoque")
.WithSummary("Histórico de movimentações do item")
.WithDescription("Array das 500 movimentações mais recentes (data desc, depois criação desc). Item inexistente ou de outra obra = 404")
.Produces<IReadOnlyList<EstoqueMovimentacaoResponse>>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

app.MapPost("/obras/{obraId:guid}/estoque/itens/{itemId:guid}/movimentacoes", async (Guid obraId, Guid itemId, CreateMovimentacaoRequest request, IValidator<CreateMovimentacaoRequest> validator, EstoqueService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // Item (desta obra) 404 antes do corpo 400.
    if (!await service.ExisteAsync(obraId, itemId, ct))
    {
        return Results.NotFound();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.RegistrarMovimentacaoAsync(obraId, itemId, request, actorId, ct);
    return result.Status switch
    {
        EstoqueStatus.AtorInexistente => Results.Unauthorized(),
        EstoqueStatus.NaoEncontrado => Results.NotFound(),
        EstoqueStatus.SaldoInsuficiente => Results.Conflict(new { message = "Saldo insuficiente: a saída é maior que a quantidade em estoque." }),
        EstoqueStatus.SaldoExcedeLimite => Results.Conflict(new { message = "A entrada levaria o saldo acima do limite permitido (9.999.999.999,99)." }),
        _ => Results.Created($"/obras/{obraId}/estoque/itens/{itemId}/movimentacoes", result.Dados)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("AddEstoqueMovimentacao")
.WithTags("Estoque")
.WithSummary("Registrar movimentação (entrada/saída)")
.WithDescription("Grava a movimentação e atualiza o saldo na mesma transação. Saída maior que o saldo = 409 (nada gravado). Devolve { movimentacao, quantidadeAtual }. Movimentações são imutáveis. Audita estoque_movimentacao_registrada")
.Produces<RegistrarMovimentacaoResponse>(StatusCodes.Status201Created)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound)
.Produces(StatusCodes.Status409Conflict);

// Proximas acoes: por obra (SPEC secao 6 item 3). Todas as rotas aninhadas na obra, AdminOrMaster, e na ordem:
// obra (404) -> ObraAccessService (403) -> parametros da query (400) / acao DESTA obra (404) -> corpo (400) -> escrita.
// Nenhuma rota de cliente. Sem maquina de estados: qualquer status pode virar outro (sem 409).
app.MapGet("/obras/{obraId:guid}/proximas-acoes", async (Guid obraId, string? busca, string? status, ProximaAcaoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var erros = new Dictionary<string, string[]>();
    if (busca is not null && busca.Trim().Length > ProximaAcaoStatusRegras.BuscaMaxima)
    {
        erros["busca"] = [$"A busca aceita no maximo {ProximaAcaoStatusRegras.BuscaMaxima} caracteres."];
    }
    else if (busca is not null && busca.Any(char.IsControl))
    {
        erros["busca"] = ["A busca contem caracteres invalidos."];
    }

    if (!ProximaAcaoService.TryParseFiltroStatus(status, out var statusFiltro))
    {
        erros["status"] = ["O status deve ser pendente, em_andamento ou concluida."];
    }

    if (erros.Count > 0)
    {
        return Results.ValidationProblem(erros);
    }

    return Results.Ok(await service.GetByObraIdAsync(obraId, busca, statusFiltro, ct));
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetProximasAcoesByObra")
.WithTags("ProximasAcoes")
.WithSummary("Listar próximas ações da obra")
.WithDescription("Array simples (sem paginação, até 500). Ordem: concluídas por último, depois prazo crescente (sem prazo no fim), depois criação. Filtros opcionais busca (descrição ou responsável, texto literal) e status (pendente|em_andamento|concluida). Obra inexistente = 404; sem acesso = 403. Somente Admin/Master")
.Produces<IReadOnlyList<ProximaAcaoResponse>>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapGet("/obras/{obraId:guid}/proximas-acoes/{id:guid}", async (Guid obraId, Guid id, ProximaAcaoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await service.GetByIdAsync(obraId, id, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetProximaAcaoById")
.WithTags("ProximasAcoes")
.WithSummary("Detalhar próxima ação")
.WithDescription("Retorna uma ação da obra. Obra inexistente ou ação inexistente/de outra obra = 404; sem acesso = 403")
.Produces<ProximaAcaoResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

app.MapPost("/obras/{obraId:guid}/proximas-acoes", async (Guid obraId, CreateProximaAcaoRequest request, IValidator<CreateProximaAcaoRequest> validator, ProximaAcaoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.CreateAsync(obraId, request, actorId, ct);
    return result.Status switch
    {
        ProximaAcaoStatus.AtorInexistente => Results.Unauthorized(),
        _ => Results.Created($"/obras/{obraId}/proximas-acoes/{result.Item!.Id}", result.Item)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateProximaAcao")
.WithTags("ProximasAcoes")
.WithSummary("Cadastrar próxima ação na obra")
.WithDescription("Descrição obrigatória (até 300); responsável (até 120), prazo (yyyy-MM-dd, 2000 a 2100) e status (padrão pendente) opcionais. Obra inexistente = 404; sem acesso = 403. Audita proxima_acao_criada. Token de usuário inexistente = 401")
.Produces<ProximaAcaoResponse>(StatusCodes.Status201Created)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapPut("/obras/{obraId:guid}/proximas-acoes/{id:guid}", async (Guid obraId, Guid id, UpdateProximaAcaoRequest request, IValidator<UpdateProximaAcaoRequest> validator, ProximaAcaoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // Acao (desta obra) 404 antes do corpo 400.
    if (!await service.ExisteAsync(obraId, id, ct))
    {
        return Results.NotFound();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateAsync(obraId, id, request, actorId, ct);
    return result.Status switch
    {
        ProximaAcaoStatus.AtorInexistente => Results.Unauthorized(),
        ProximaAcaoStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.Ok(result.Item)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateProximaAcao")
.WithTags("ProximasAcoes")
.WithSummary("Atualizar próxima ação")
.WithDescription("Substituição completa (status obrigatório; responsável e prazo ausentes limpam o campo). Obra inexistente ou ação inexistente/de outra obra = 404 (antes do corpo); sem acesso = 403. Audita proxima_acao_atualizada")
.Produces<ProximaAcaoResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapDelete("/obras/{obraId:guid}/proximas-acoes/{id:guid}", async (Guid obraId, Guid id, ProximaAcaoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.DeleteAsync(obraId, id, actorId, ct);
    return result.Status switch
    {
        ProximaAcaoStatus.AtorInexistente => Results.Unauthorized(),
        ProximaAcaoStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.NoContent()
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteProximaAcao")
.WithTags("ProximasAcoes")
.WithSummary("Remover próxima ação")
.WithDescription("Exclusão definitiva (nenhuma tabela referencia ações). Obra inexistente ou ação inexistente/de outra obra = 404; sem acesso = 403. Audita proxima_acao_removida")
.Produces(StatusCodes.Status204NoContent)
.Produces(StatusCodes.Status404NotFound);

// RDO (diario de obra; SPEC secao 6 item 6): por obra, um registro por dia. Todas as rotas aninhadas na obra, AdminOrMaster, e na ordem:
// obra (404) -> ObraAccessService (403) -> parametros da query (400) / RDO DESTA obra (404) -> corpo (400) -> duplicata (409) -> escrita.
// O cliente NAO ve o RDO (nenhuma rota de cliente, nenhum DTO de cliente alcanca estes tipos).
app.MapGet("/obras/{obraId:guid}/rdo", async (Guid obraId, RdoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct, string? pageIndex = null, string? pageSize = null, string? dataInicio = null, string? dataFim = null) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // Paginacao e datas chegam como texto para que o 400 so aconteca depois do acesso.
    if (!RdoService.TryParseConsulta(pageIndex, pageSize, dataInicio, dataFim, out var consulta, out var erros))
    {
        return Results.ValidationProblem(erros);
    }

    return Results.Ok(await service.GetPagedAsync(obraId, consulta, ct));
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetRdoByObra")
.WithTags("Rdo")
.WithSummary("Listar RDOs da obra")
.WithDescription("Paginado ({ totalItems, pageIndex, pageSize, items }; pageIndex base 0, pageSize 1..100, padrão 20), data mais nova primeiro. Filtro opcional dataInicio/dataFim (yyyy-MM-dd, inclusivos; fim >= início). Item resumo com servicosExecutados truncado em 200 caracteres no total (termina em reticências). Obra inexistente = 404; sem acesso = 403; parâmetros inválidos = 400. Somente Admin/Master")
.Produces<PagedResult<RdoResumoResponse>>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapGet("/obras/{obraId:guid}/rdo/{id:guid}", async (Guid obraId, Guid id, RdoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var result = await service.GetByIdAsync(obraId, id, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetRdoById")
.WithTags("Rdo")
.WithSummary("Detalhar RDO")
.WithDescription("Retorna o RDO completo (equipe, totalPessoas, textos, criadoPor). Obra inexistente ou RDO inexistente/de outra obra = 404; sem acesso = 403")
.Produces<RdoResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

app.MapPost("/obras/{obraId:guid}/rdo", async (Guid obraId, CreateRdoRequest request, IValidator<CreateRdoRequest> validator, RdoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.CreateAsync(obraId, request, actorId, ct);
    return result.Status switch
    {
        RdoResultadoStatus.AtorInexistente => Results.Unauthorized(),
        RdoResultadoStatus.DataDuplicada => Results.Conflict(new { message = "Ja existe um RDO desta obra nesta data." }),
        _ => Results.Created($"/obras/{obraId}/rdo/{result.Item!.Id}", result.Item)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateRdo")
.WithTags("Rdo")
.WithSummary("Registrar RDO da obra")
.WithDescription("data (yyyy-MM-dd, 2000-01-01 até hoje em São Paulo), climaManha/climaTarde (sol|nublado|chuva|chuva_forte), condicaoTrabalho (normal|parcial|paralisado) e servicosExecutados (1 a 4000) obrigatórios; equipe (0 a 30 itens { funcao 1..80, quantidade 1..999 }, funções distintas), ocorrencias (até 4000) e observacoes (até 2000) opcionais. Um RDO por obra e data: duplicata = 409. Obra inexistente = 404; sem acesso = 403. Audita rdo_criado. Token de usuário inexistente = 401")
.Produces<RdoResponse>(StatusCodes.Status201Created)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound)
.Produces(StatusCodes.Status409Conflict);

app.MapPut("/obras/{obraId:guid}/rdo/{id:guid}", async (Guid obraId, Guid id, UpdateRdoRequest request, IValidator<UpdateRdoRequest> validator, RdoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    // RDO (desta obra) 404 antes do corpo 400.
    if (!await service.ExisteAsync(obraId, id, ct))
    {
        return Results.NotFound();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateAsync(obraId, id, request, actorId, ct);
    return result.Status switch
    {
        RdoResultadoStatus.AtorInexistente => Results.Unauthorized(),
        RdoResultadoStatus.NaoEncontrado => Results.NotFound(),
        RdoResultadoStatus.DataDuplicada => Results.Conflict(new { message = "Ja existe um RDO desta obra nesta data." }),
        _ => Results.Ok(result.Item)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateRdo")
.WithTags("Rdo")
.WithSummary("Atualizar RDO")
.WithDescription("Substituição completa (mesmos campos e regras do POST; equipe, ocorrencias e observacoes ausentes limpam o campo). Mudar a data para a de outro RDO da obra = 409. Obra inexistente ou RDO inexistente/de outra obra = 404 (antes do corpo); sem acesso = 403. Audita rdo_atualizado (nomes dos campos alterados)")
.Produces<RdoResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound)
.Produces(StatusCodes.Status409Conflict);

app.MapDelete("/obras/{obraId:guid}/rdo/{id:guid}", async (Guid obraId, Guid id, RdoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.DeleteAsync(obraId, id, actorId, ct);
    return result.Status switch
    {
        RdoResultadoStatus.AtorInexistente => Results.Unauthorized(),
        RdoResultadoStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.NoContent()
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteRdo")
.WithTags("Rdo")
.WithSummary("Remover RDO")
.WithDescription("Exclusão definitiva. Obra inexistente ou RDO inexistente/de outra obra = 404; sem acesso = 403. Audita rdo_removido")
.Produces(StatusCodes.Status204NoContent)
.Produces(StatusCodes.Status404NotFound);

// Pipeline (CRM de oportunidades): cadastro global (sem escopo de obra, entao sem ObraAccessService). Tudo AdminOrMaster.
// Valor estimado e probabilidade sao internos: nenhuma rota de cliente expoe o pipeline.
app.MapPost("/pipeline", async (CreatePipelineRequest request, IValidator<CreatePipelineRequest> validator, PipelineService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.CreateAsync(request, actorId, ct);
    return result.Status switch
    {
        PipelineStatus.AtorInexistente => Results.Unauthorized(),
        _ => Results.Created($"/pipeline/{result.Pipeline!.Id}", result.Pipeline)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreatePipeline")
.WithTags("Pipeline")
.WithSummary("Cadastrar oportunidade")
.WithDescription("Cadastra oportunidade do funil (nome e etapa obrigatórios; etapa: lead, contato, proposta, negociacao, ganho, perdido). Audita pipeline_criado. Token de usuário inexistente = 401")
.Produces<PipelineResponse>(StatusCodes.Status201Created)
.ProducesValidationProblem();

app.MapGet("/pipeline/{id:guid}", async (Guid id, PipelineService service, CancellationToken ct) =>
{
    var result = await service.GetByIdAsync(id, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetPipelineById")
.WithTags("Pipeline")
.WithSummary("Detalhar oportunidade")
.WithDescription("Retorna uma oportunidade. Inexistente = 404")
.Produces<PipelineResponse>(StatusCodes.Status200OK)
.Produces(StatusCodes.Status404NotFound);

app.MapGet("/pipeline", async (string? busca, string? etapa, PipelineService service, CancellationToken ct) =>
{
    var errors = new Dictionary<string, string[]>();
    if (busca is not null && busca.Trim().Length > 150)
    {
        errors["busca"] = ["A busca aceita no maximo 150 caracteres."];
    }

    if (!string.IsNullOrWhiteSpace(etapa) && !PipelineService.EtapaValida(etapa))
    {
        errors["etapa"] = ["A etapa deve ser lead, contato, proposta, negociacao, ganho ou perdido."];
    }

    if (errors.Count > 0)
    {
        return Results.ValidationProblem(errors);
    }

    var result = await service.GetAllAsync(new PipelineFiltro(busca, etapa), ct);
    return Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetPipeline")
.WithTags("Pipeline")
.WithSummary("Listar oportunidades")
.WithDescription("Lista simples (sem paginação), mais recentes primeiro. Filtros opcionais: busca (nome do cliente potencial, texto literal) e etapa (lead, contato, proposta, negociacao, ganho, perdido; outro valor = 400). Linhas antigas com etapa fora da lista aparecem só sem filtro de etapa")
.Produces<IReadOnlyList<PipelineResponse>>(StatusCodes.Status200OK)
.ProducesValidationProblem();

app.MapPut("/pipeline/{id:guid}", async (Guid id, UpdatePipelineRequest request, IValidator<UpdatePipelineRequest> validator, PipelineService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    // Padrao do projeto: 404 (recurso) -> corpo (400) -> escrita.
    if (!await service.ExisteAsync(id, ct))
    {
        return Results.NotFound();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateAsync(id, request, actorId, ct);
    return result.Status switch
    {
        PipelineStatus.AtorInexistente => Results.Unauthorized(),
        PipelineStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.Ok(result.Pipeline)
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdatePipeline")
.WithTags("Pipeline")
.WithSummary("Atualizar oportunidade")
.WithDescription("Substitui todos os campos (nome e etapa obrigatórios); mover entre etapas é um PUT com a nova etapaFunil. Inexistente = 404 (antes do corpo). Audita pipeline_atualizado")
.Produces<PipelineResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapDelete("/pipeline/{id:guid}", async (Guid id, PipelineService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.DeleteAsync(id, actorId, ct);
    return result.Status switch
    {
        PipelineStatus.AtorInexistente => Results.Unauthorized(),
        PipelineStatus.NaoEncontrado => Results.NotFound(),
        _ => Results.NoContent()
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeletePipeline")
.WithTags("Pipeline")
.WithSummary("Remover oportunidade")
.WithDescription("Exclusão definitiva (nenhuma tabela referencia pipeline). Inexistente = 404. Audita pipeline_removido")
.Produces(StatusCodes.Status204NoContent)
.Produces(StatusCodes.Status404NotFound);

app.MapPost("/notificacoes", async (CreateNotificacaoRequest request, IValidator<CreateNotificacaoRequest> validator, NotificacaoEnvioService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Padrao: resolve a obra (404) -> acesso (403) -> corpo (400) -> destinatario cliente ativo da obra (400) -> INSERT.
    if (await obraService.GetByIdAsync(request.ObraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, request.ObraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var atorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.CreateAsync(request, atorId);

    return result.Status switch
    {
        NotificacaoEnvioStatus.Ok => Results.Created($"/notificacoes/{result.Notificacao!.Id}", result.Notificacao),
        // Mesma resposta para usuario inexistente, inativo, nao-cliente ou de outra obra (nao revela quem existe).
        NotificacaoEnvioStatus.DestinatarioInvalido => Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["UserId"] = ["O destinatario deve ser um cliente ativo desta obra."]
        }),
        _ => Results.BadRequest(new { message = "Notificacao invalida." })
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateNotificacao")
.WithDescription("Cria uma notificação do app para um cliente ativo da obra (módulos da lista fechada). Obra inexistente = 404; sem acesso = 403; destinatário que não é cliente ativo da obra = 400. Não envia e-mail/WhatsApp. Audita notificacao_enviada");

app.MapPost("/obras/{obraId:guid}/notificacoes", async (Guid obraId, NotificarObraRequest request, IValidator<NotificarObraRequest> validator, NotificacaoEnvioService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    // Padrao: obra (404) -> acesso (403) -> corpo (400) -> sem clientes (409) -> INSERTs numa transacao.
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var atorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.NotificarObraAsync(obraId, request, atorId);

    return result.Status switch
    {
        NotificacaoEnvioStatus.Ok => Results.Created($"/obras/{obraId}/notificacoes", new NotificarObraResponse(result.Enviadas)),
        NotificacaoEnvioStatus.SemClientes => Results.Conflict(new { message = "Esta obra nao tem nenhum cliente ativo vinculado para receber o aviso." }),
        _ => Results.BadRequest(new { message = "Notificacao invalida." })
    };
})
.RequireAuthorization("AdminOrMaster")
.WithName("NotificarObra")
.WithDescription("Notifica no app todos os clientes ativos da obra sobre os módulos atualizados (uma notificação por cliente, numa transação). 409 se a obra não tem cliente ativo. Não envia e-mail/WhatsApp. Somente Admin/Master; audita notificacao_enviada");

app.MapGet("/obras/{obraId:guid}/notificacoes/destinatarios", async (Guid obraId, NotificacaoEnvioService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    return Results.Ok(await service.GetDestinatariosAsync(obraId));
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetNotificacaoDestinatarios")
.WithDescription("Lista os clientes ativos vinculados à obra (id e nome, por nome) que receberiam o aviso. Somente Admin/Master");

app.MapGet("/notificacoes/minhas", async (ClaimsPrincipal principal, NotificacaoService service) =>
{
    var userId = Guid.Parse(principal.FindFirstValue(ClaimTypes.NameIdentifier)!);
    var result = await service.GetByUserIdAsync(userId);
    return Results.Ok(result);
})
.RequireAuthorization()
.WithName("GetMinhasNotificacoes")
.WithDescription("Lista notificações do usuário autenticado");

app.MapPost("/notificacoes/{id:guid}/marcar-lida", async (Guid id, ClaimsPrincipal principal, NotificacaoService service) =>
{
    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);

    try
    {
        await service.MarkAsReadAsync(id, userId);
        return Results.NoContent();
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }
    catch (InvalidOperationException)
    {
        return Results.NotFound();
    }
})
.RequireAuthorization()
.WithName("MarkNotificacaoAsRead")
.WithDescription("Marca notificação como lida (IDOR prevention)");

// Historico/Log (SPEC secao 6 item 22). Somente Master: a policy barra Admin/Client (403) e anonimo (401) antes do handler,
// entao o repositorio nem e consultado. Nenhum id de obra na rota: o log e global.
app.MapGet("/auditoria", async (LogAuditoriaService service, CancellationToken ct, string? acao, string? entidade, string? userId, string? de, string? ate, string? busca, int pageIndex = 0, int pageSize = 20) =>
{
    if (!LogAuditoriaService.TryParseConsulta(pageIndex, pageSize, acao, entidade, userId, de, ate, busca, out var filtro, out var erros))
    {
        return Results.ValidationProblem(erros);
    }

    var result = await service.GetPagedAsync(filtro, pageIndex, pageSize, ct);
    return Results.Ok(result);
})
.RequireAuthorization("MasterOnly")
.WithName("GetAuditoria")
.WithTags("Auditoria")
.WithSummary("Listar o log de auditoria")
.WithDescription("Listagem geral paginada (mais recente primeiro, desempate por id). Somente Master. Filtros opcionais, todos no SQL e combinados com E: acao e entidade (igualdade exata, até 100), userId (guid), de/ate (yyyy-MM-dd, inclusivos, em UTC, ate >= de) e busca (até 150, literal, em acao/entidade/nome/e-mail do autor). detalhes sai como objeto JSON mascarado (chaves sensíveis = \"***\"). 400 no formato { errors: { campo: [...] } }; paginação inválida em errors.paginacao")
.Produces<KhazObras.Application.Dtos.Common.PagedResult<LogAuditoriaListItemResponse>>(StatusCodes.Status200OK)
.ProducesValidationProblem();

// Registrada ANTES da rota por entidade; nao colidem de qualquer forma (um segmento x dois segmentos).
app.MapGet("/auditoria/opcoes", async (LogAuditoriaService service, CancellationToken ct) =>
{
    var result = await service.GetOpcoesAsync(ct);
    return Results.Ok(result);
})
.RequireAuthorization("MasterOnly")
.WithName("GetAuditoriaOpcoes")
.WithTags("Auditoria")
.WithSummary("Opções dos filtros do log")
.WithDescription("Ações e entidades distintas já gravadas, ordenadas (até 500 e 200). Somente Master")
.Produces<LogAuditoriaOpcoesResponse>(StatusCodes.Status200OK);

app.MapGet("/auditoria/{entidade}/{entidadeId:guid}", async (string entidade, Guid entidadeId, LogAuditoriaService service) =>
{
    var erro = LogAuditoriaService.ValidarEntidade(entidade);
    if (erro is not null)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["entidade"] = [erro] });
    }

    var result = await service.GetByEntidadeAsync(entidade, entidadeId);
    return Results.Ok(result);
})
.RequireAuthorization("MasterOnly")
.WithName("GetAuditoriaByEntidade")
.WithTags("Auditoria")
.WithDescription("Consulta log de auditoria por entidade (somente Master). entidade até 100 caracteres, sem controle (400). detalhes continua texto JSON, com chaves sensíveis mascaradas (\"***\")");

app.MapPost("/users/{userId:guid}/obras/{obraId:guid}", async (Guid userId, Guid obraId, UserService userService, ClaimsPrincipal principal) =>
{
    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await userService.LinkObraAsync(userId, obraId, actorId);
    return result.Status == UserOperationStatus.NotFound ? Results.NotFound() : Results.NoContent();
})
.RequireAuthorization("MasterOnly")
.WithName("LinkUserToObra")
.WithDescription("Vincula usuário a uma obra (somente Master). Usuário ou obra inexistente = 404; vínculo repetido = 204 sem duplicar; audita usuario_vinculado_obra");

app.MapDelete("/users/{userId:guid}/obras/{obraId:guid}", async (Guid userId, Guid obraId, UserService userService, ClaimsPrincipal principal) =>
{
    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await userService.UnlinkObraAsync(userId, obraId, actorId);
    return result.Status == UserOperationStatus.NotFound ? Results.NotFound() : Results.NoContent();
})
.RequireAuthorization("MasterOnly")
.WithName("UnlinkUserFromObra")
.WithDescription("Remove o vínculo entre usuário e obra (somente Master). Vínculo inexistente = 404; audita usuario_desvinculado_obra");

app.MapGet("/users/{id:guid}", async (Guid id, UserService userService) =>
{
    var result = await userService.GetDetalheAsync(id);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("MasterOnly")
.WithName("GetUserById")
.WithDescription("Detalhe do usuário com as obras vinculadas (id e nome; somente Master). Nunca devolve hash de senha");

app.MapPatch("/users/{id:guid}/ativo", async (Guid id, UpdateUserAtivoRequest request, IValidator<UpdateUserAtivoRequest> validator, UserService userService, IUserRepository userRepository, ClaimsPrincipal principal) =>
{
    // Padrao: 404 (usuario) -> corpo (400) -> 409 (auto-desativacao / ultimo Master).
    if (await userRepository.GetByIdAsync(id) is null)
    {
        return Results.NotFound();
    }

    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await userService.SetAtivoAsync(id, request.IsActive!.Value, actorId);

    return result.Status switch
    {
        UserOperationStatus.NotFound => Results.NotFound(),
        UserOperationStatus.Conflict => Results.Conflict(new { message = result.Message }),
        _ => Results.NoContent()
    };
})
.RequireAuthorization("MasterOnly")
.WithName("SetUserAtivo")
.WithDescription("Desativa/reativa o login do usuário (somente Master). Idempotente; desativar a si mesmo ou o último Master ativo = 409. Audita usuario_desativado/usuario_reativado. Token já emitido segue válido até expirar (V1)");

app.MapGet("/users", async (IUserRepository userRepository) =>
{
    var users = await userRepository.GetAllAsync();
    var result = users.Select(u => new UserResponse(u.Id, u.Name, u.Email, u.Role.ToString(), u.IsActive, u.CreatedAt)).ToList();
    return Results.Ok(result);
})
.RequireAuthorization("MasterOnly")
.WithName("GetUsers")
.WithDescription("Lista todos os usuários (somente Master)");

app.MapPost("/users/me/senha", async (ChangePasswordRequest request, IValidator<ChangePasswordRequest> validator, UserService userService, ClaimsPrincipal principal) =>
{
    // O alvo e SEMPRE o dono do token; o corpo nao tem (e nao aceita) id de usuario. Nunca logar o corpo.
    var validation = await validator.ValidateAsync(request);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var userId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await userService.ChangeOwnPasswordAsync(userId, request.SenhaAtual!, request.NovaSenha!);

    return result switch
    {
        ChangePasswordStatus.Ok => Results.NoContent(),
        // 400 (e nao 401): o front trata 401 como sessao expirada e desloga.
        ChangePasswordStatus.SenhaAtualIncorreta => Results.BadRequest(new { message = "Senha atual incorreta." }),
        ChangePasswordStatus.UsuarioInativo => Results.Forbid(),
        _ => Results.Unauthorized()
    };
})
.RequireAuthorization()
.WithName("ChangeOwnPassword")
.WithDescription("Troca a própria senha (qualquer usuário autenticado; o id vem do token). 204; senha atual errada ou nova inválida/igual à atual = 400; conta inativa = 403. Audita senha_alterada (ou senha_alteracao_falhou na senha atual errada) sem senha nem hash. Token já emitido segue válido até expirar (V1)");

app.MapGet("/empresa", async (EmpresaService service, CancellationToken ct) =>
{
    var result = await service.GetAsync(ct);
    return Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetEmpresa")
.WithTags("Administração")
.WithSummary("Dados da empresa")
.WithDescription("Retorna os dados da empresa (linha única). Empresa ainda não cadastrada = 200 com nome vazio e updatedAt nulo (sem 404)")
.Produces<EmpresaResponse>(StatusCodes.Status200OK);

app.MapPut("/empresa", async (SaveEmpresaRequest request, IValidator<SaveEmpresaRequest> validator, EmpresaService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.SaveAsync(request, actorId, ct);
    // Token valido de usuario que nao existe mais: 401 (nunca 500 por FK), sem gravar nada.
    return result is null ? Results.Unauthorized() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("SaveEmpresa")
.WithTags("Administração")
.WithSummary("Salvar dados da empresa")
.WithDescription("Cria (primeira vez) ou atualiza os dados da empresa; substitui todos os campos. Nome obrigatório. Audita empresa_atualizada. Token de usuário inexistente = 401")
.Produces<EmpresaResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem();

app.MapGet("/equipe", async (EquipeService service, CancellationToken ct) =>
{
    var result = await service.GetAllAsync(ct);
    return Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetEquipe")
.WithTags("Administração")
.WithSummary("Listar equipe")
.WithDescription("Lista os colaboradores fixos ordenados por nome (inclui valorDiaria, custo interno: só Admin/Master)")
.Produces<IReadOnlyList<EquipeMembroResponse>>(StatusCodes.Status200OK);

app.MapPost("/equipe", async (CreateEquipeMembroRequest request, IValidator<CreateEquipeMembroRequest> validator, EquipeService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.CreateAsync(request, actorId, ct);
    return Results.Created($"/equipe/{result.Id}", result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("CreateEquipeMembro")
.WithTags("Administração")
.WithSummary("Cadastrar colaborador")
.WithDescription("Cadastra colaborador da equipe fixa (status padrão ativo). Audita equipe_criada")
.Produces<EquipeMembroResponse>(StatusCodes.Status201Created)
.ProducesValidationProblem();

app.MapPut("/equipe/{id:guid}", async (Guid id, UpdateEquipeMembroRequest request, IValidator<UpdateEquipeMembroRequest> validator, EquipeService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    // Padrao do projeto: 404 (recurso) -> corpo (400) -> escrita.
    if (!await service.ExisteAsync(id, ct))
    {
        return Results.NotFound();
    }

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.UpdateAsync(id, request, actorId, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
})
.RequireAuthorization("AdminOrMaster")
.WithName("UpdateEquipeMembro")
.WithTags("Administração")
.WithSummary("Atualizar colaborador")
.WithDescription("Substitui os dados do colaborador (status obrigatório). Inexistente = 404. Audita equipe_atualizada")
.Produces<EquipeMembroResponse>(StatusCodes.Status200OK)
.ProducesValidationProblem()
.Produces(StatusCodes.Status404NotFound);

app.MapDelete("/equipe/{id:guid}", async (Guid id, EquipeService service, ClaimsPrincipal principal, CancellationToken ct) =>
{
    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var removido = await service.DeleteAsync(id, actorId, ct);
    return removido ? Results.NoContent() : Results.NotFound();
})
.RequireAuthorization("AdminOrMaster")
.WithName("DeleteEquipeMembro")
.WithTags("Administração")
.WithSummary("Remover colaborador")
.WithDescription("Remove o colaborador da equipe (exclusão definitiva). Inexistente = 404. Audita equipe_removida")
.Produces(StatusCodes.Status204NoContent)
.Produces(StatusCodes.Status404NotFound);

// PDF consolidado final da obra (SPEC secao 7). So Admin/Master (o cliente recebe o PDF entregue pelo engenheiro). Ordem:
// obra (404) -> ObraAccessService (403) -> usuario do token (401) -> vaga de geracao (429) -> leituras presas a obra_id -> R2 -> PDF.
// O arquivo e gerado na hora e nada fica salvo. Nunca tem custo real nem margem (modelo proprio; ver RelatorioConsolidadoService).
app.MapGet("/obras/{obraId:guid}/relatorio-consolidado", async (Guid obraId, RelatorioConsolidadoService service, ObraService obraService, ObraAccessService accessService, ClaimsPrincipal principal, HttpContext httpContext, ILogger<Program> logger, CancellationToken ct) =>
{
    if (await obraService.GetByIdAsync(obraId) is null)
    {
        return Results.NotFound();
    }

    try
    {
        await accessService.EnsureAccessAsync(principal, obraId);
    }
    catch (UnauthorizedAccessException)
    {
        return Results.Forbid();
    }

    var actorId = Guid.Parse(principal.FindFirst(ClaimTypes.NameIdentifier)!.Value);
    var result = await service.GerarAsync(obraId, actorId, ct);

    switch (result.Status)
    {
        case RelatorioConsolidadoStatus.ObraNaoEncontrada:
            return Results.NotFound();
        case RelatorioConsolidadoStatus.AtorInexistente:
            return Results.Unauthorized();
        case RelatorioConsolidadoStatus.Ocupado:
            httpContext.Response.Headers.RetryAfter = RelatorioConsolidadoLimites.RetryAfterSegundos.ToString(System.Globalization.CultureInfo.InvariantCulture);
            return Results.Json(
                new { message = "Já há relatórios consolidados sendo gerados. Tente novamente em alguns segundos." },
                statusCode: StatusCodes.Status429TooManyRequests);
        case RelatorioConsolidadoStatus.TempoEsgotado:
            logger.LogWarning("Geracao do PDF consolidado da obra {ObraId} passou do tempo maximo", obraId);
            return Results.Json(
                new { message = "A geração do relatório demorou mais que o permitido. Tente novamente; se persistir, avise o suporte." },
                statusCode: StatusCodes.Status504GatewayTimeout);
    }

    if (result.FotosIndisponiveis > 0)
    {
        logger.LogWarning("PDF consolidado da obra {ObraId}: {Indisponiveis} foto(s) sem imagem", obraId, result.FotosIndisponiveis);
    }

    // Nome so com [a-z0-9-] (RelatorioConsolidadoNomeArquivo); o nome bruto da obra nunca vai ao cabecalho.
    httpContext.Response.Headers.CacheControl = "no-store";
    httpContext.Response.Headers["X-Content-Type-Options"] = "nosniff";
    httpContext.Response.Headers.ContentDisposition = $"attachment; filename=\"{result.NomeArquivo}\"";
    return Results.File(result.Pdf!, "application/pdf");
})
.RequireAuthorization("AdminOrMaster")
.WithName("GetRelatorioConsolidado")
.WithTags("Relatório consolidado")
.WithSummary("Gerar o PDF consolidado final da obra")
.WithDescription("Gera na hora (nada é salvo) o PDF com capa, resumo, etapas, medições, contratos e pagamentos, relatórios mensais publicados, relatório fotográfico (até 60 imagens), projetos e RDOs (até 400). Nunca contém custo real nem margem. Somente Admin/Master (cliente = 403). Obra inexistente = 404; sem token = 401. 429 + Retry-After se já houver 2 gerações em andamento; 504 se passar de 60 s. Audita relatorio_consolidado_gerado (só contagens). Resposta application/pdf com Content-Disposition attachment, Cache-Control no-store e X-Content-Type-Options nosniff")
.Produces(StatusCodes.Status200OK, contentType: "application/pdf")
.Produces(StatusCodes.Status401Unauthorized)
.Produces(StatusCodes.Status403Forbidden)
.Produces(StatusCodes.Status404NotFound)
.Produces(StatusCodes.Status429TooManyRequests)
.Produces(StatusCodes.Status504GatewayTimeout);

app.Run();

// Necessario para WebApplicationFactory<Program> nos testes de integracao HTTP.
public partial class Program { }
