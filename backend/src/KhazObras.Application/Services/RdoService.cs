using System.Globalization;
using System.Text.Json;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Dtos.Common;
using KhazObras.Application.Dtos.Rdo;
using KhazObras.Application.Validators;
using KhazObras.Domain.Entities;

namespace KhazObras.Application.Services;

/// <summary>
/// RDO (diario de obra) por obra. O acesso a obra (404 da obra, <c>EnsureAccessAsync</c>) e decidido no endpoint, antes de chamar
/// este servico; aqui todo acesso leva o <c>obraId</c>. Ordem de escrita: ator existe (senao 401, a auditoria tem FK para users)
/// -> RDO desta obra (PUT) -> data duplicada (409) -> grava -> audita so ids e nomes de campos.
/// </summary>
public sealed class RdoService
{
    private const string Entidade = "rdo";

    public const int PageSizeMaximo = 100;
    public const int PageSizePadrao = 20;

    private readonly IRdoRepository _repository;
    private readonly IUserRepository _userRepository;
    private readonly LogAuditoriaService _auditoria;

    public RdoService(IRdoRepository repository, IUserRepository userRepository, LogAuditoriaService auditoria)
    {
        _repository = repository;
        _userRepository = userRepository;
        _auditoria = auditoria;
    }

    /// <summary>
    /// Interpreta a query string da listagem (tudo texto, para que o 400 so aconteca depois do acesso). Ausente = padrao
    /// (pageIndex 0, pageSize 20). Datas em <c>yyyy-MM-dd</c> (ano 2000 a 2100); <c>dataFim</c> nao pode ser anterior a <c>dataInicio</c>.
    /// Devolve false com os erros por campo (<c>paginacao</c>, <c>dataInicio</c>, <c>dataFim</c>).
    /// </summary>
    public static bool TryParseConsulta(
        string? pageIndexTexto, string? pageSizeTexto, string? dataInicioTexto, string? dataFimTexto,
        out RdoConsulta consulta, out Dictionary<string, string[]> erros)
    {
        erros = new Dictionary<string, string[]>();
        consulta = new RdoConsulta(0, PageSizePadrao, null, null);

        var pageIndex = 0;
        var pageSize = PageSizePadrao;
        var paginacaoValida =
            LerInteiro(pageIndexTexto, 0, out pageIndex) &&
            LerInteiro(pageSizeTexto, PageSizePadrao, out pageSize) &&
            pageIndex >= 0 && pageSize >= 1 && pageSize <= PageSizeMaximo;
        if (!paginacaoValida)
        {
            erros["paginacao"] = [$"pageIndex deve ser >= 0 e pageSize deve estar entre 1 e {PageSizeMaximo}."];
        }

        var inicio = LerData(dataInicioTexto, "dataInicio", erros);
        var fim = LerData(dataFimTexto, "dataFim", erros);
        if (inicio is not null && fim is not null && fim < inicio)
        {
            erros["dataFim"] = ["dataFim nao pode ser anterior a dataInicio."];
        }

        if (erros.Count > 0)
        {
            return false;
        }

        consulta = new RdoConsulta(pageIndex, pageSize, inicio, fim);
        return true;
    }

    public async Task<PagedResult<RdoResumoResponse>> GetPagedAsync(Guid obraId, RdoConsulta consulta, CancellationToken ct = default)
    {
        var (items, total) = await _repository.GetPagedAsync(
            obraId, consulta.DataInicio, consulta.DataFim, consulta.PageIndex, consulta.PageSize, ct);
        return new PagedResult<RdoResumoResponse>(total, consulta.PageIndex, consulta.PageSize, items.Select(ToResumo).ToList());
    }

    public async Task<RdoResponse?> GetByIdAsync(Guid obraId, Guid id, CancellationToken ct = default)
    {
        var rdo = await _repository.GetByIdAsync(obraId, id, ct);
        return rdo is null ? null : ToResponse(rdo);
    }

    public async Task<bool> ExisteAsync(Guid obraId, Guid id, CancellationToken ct = default) =>
        await _repository.GetByIdAsync(obraId, id, ct) is not null;

    public async Task<RdoResultado> CreateAsync(Guid obraId, CreateRdoRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new RdoResultado(RdoResultadoStatus.AtorInexistente);
        }

        var data = request.Data!.Value;
        if (await _repository.ExisteDataAsync(obraId, data, null, ct))
        {
            return new RdoResultado(RdoResultadoStatus.DataDuplicada);
        }

        var agora = DateTime.UtcNow;
        Rdo created;
        try
        {
            created = await _repository.CreateAsync(Montar(Guid.NewGuid(), obraId, request, actorUserId, agora, agora), ct);
        }
        catch (RdoDataDuplicadaException)
        {
            return new RdoResultado(RdoResultadoStatus.DataDuplicada);
        }

        await _auditoria.RegistrarAsync(actorUserId, "rdo_criado", Entidade, created.Id);
        return new RdoResultado(RdoResultadoStatus.Ok, ToResponse(created));
    }

    public async Task<RdoResultado> UpdateAsync(Guid obraId, Guid id, UpdateRdoRequest request, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new RdoResultado(RdoResultadoStatus.AtorInexistente);
        }

        var atual = await _repository.GetByIdAsync(obraId, id, ct);
        if (atual is null)
        {
            return new RdoResultado(RdoResultadoStatus.NaoEncontrado);
        }

        var data = request.Data!.Value;
        if (data != atual.Data && await _repository.ExisteDataAsync(obraId, data, id, ct))
        {
            return new RdoResultado(RdoResultadoStatus.DataDuplicada);
        }

        var nova = Montar(id, obraId, request, atual.CreatedByUserId, atual.CreatedAt, DateTime.UtcNow);
        Rdo? updated;
        try
        {
            updated = await _repository.UpdateAsync(nova, ct);
        }
        catch (RdoDataDuplicadaException)
        {
            return new RdoResultado(RdoResultadoStatus.DataDuplicada);
        }

        if (updated is null)
        {
            return new RdoResultado(RdoResultadoStatus.NaoEncontrado);
        }

        // So nomes de campos, nunca valores.
        var detalhes = JsonSerializer.Serialize(new { campos = CamposAlterados(atual, updated) });
        await _auditoria.RegistrarAsync(actorUserId, "rdo_atualizado", Entidade, id, detalhes);
        return new RdoResultado(RdoResultadoStatus.Ok, ToResponse(updated));
    }

    public async Task<RdoResultado> DeleteAsync(Guid obraId, Guid id, Guid actorUserId, CancellationToken ct = default)
    {
        if (await _userRepository.GetByIdAsync(actorUserId) is null)
        {
            return new RdoResultado(RdoResultadoStatus.AtorInexistente);
        }

        if (!await _repository.DeleteAsync(obraId, id, ct))
        {
            return new RdoResultado(RdoResultadoStatus.NaoEncontrado);
        }

        await _auditoria.RegistrarAsync(actorUserId, "rdo_removido", Entidade, id);
        return new RdoResultado(RdoResultadoStatus.Ok);
    }

    // Corpo ja validado: textos aparados, opcionais vazios viram null, clima/condicao em snake_case do banco.
    private static Rdo Montar(Guid id, Guid obraId, IRdoCampos campos, Guid? autorId, DateTime criadoEm, DateTime atualizadoEm) => new()
    {
        Id = id,
        ObraId = obraId,
        Data = campos.Data!.Value,
        ClimaManha = RdoRegras.NormalizarClima(campos.ClimaManha)!,
        ClimaTarde = RdoRegras.NormalizarClima(campos.ClimaTarde)!,
        CondicaoTrabalho = RdoRegras.NormalizarCondicao(campos.CondicaoTrabalho)!,
        Equipe = (campos.Equipe ?? [])
            .Select(i => new RdoEquipeItem(i!.Funcao!.Trim(), i.Quantidade!.Value))
            .ToList(),
        ServicosExecutados = campos.ServicosExecutados!.Trim(),
        Ocorrencias = EmpresaService.Limpar(campos.Ocorrencias),
        Observacoes = EmpresaService.Limpar(campos.Observacoes),
        CreatedByUserId = autorId,
        CreatedAt = criadoEm,
        UpdatedAt = atualizadoEm
    };

    private static List<string> CamposAlterados(Rdo antes, Rdo depois)
    {
        var campos = new List<string>();
        if (antes.Data != depois.Data) campos.Add("data");
        if (antes.ClimaManha != depois.ClimaManha) campos.Add("climaManha");
        if (antes.ClimaTarde != depois.ClimaTarde) campos.Add("climaTarde");
        if (antes.CondicaoTrabalho != depois.CondicaoTrabalho) campos.Add("condicaoTrabalho");
        if (!antes.Equipe.SequenceEqual(depois.Equipe)) campos.Add("equipe");
        if (antes.ServicosExecutados != depois.ServicosExecutados) campos.Add("servicosExecutados");
        if (antes.Ocorrencias != depois.Ocorrencias) campos.Add("ocorrencias");
        if (antes.Observacoes != depois.Observacoes) campos.Add("observacoes");
        return campos;
    }

    private static RdoResumoResponse ToResumo(Rdo r) =>
        new(
            r.Id,
            r.Data,
            RdoRegras.ClimaParaResposta(r.ClimaManha),
            RdoRegras.ClimaParaResposta(r.ClimaTarde),
            RdoRegras.CondicaoParaResposta(r.CondicaoTrabalho),
            RdoRegras.TotalPessoas(r.Equipe),
            RdoRegras.Resumir(r.ServicosExecutados),
            !string.IsNullOrWhiteSpace(r.Ocorrencias));

    private static RdoResponse ToResponse(Rdo r) =>
        new(
            r.Id,
            r.ObraId,
            r.Data,
            RdoRegras.ClimaParaResposta(r.ClimaManha),
            RdoRegras.ClimaParaResposta(r.ClimaTarde),
            RdoRegras.CondicaoParaResposta(r.CondicaoTrabalho),
            r.Equipe.Select(i => new RdoEquipeItemResponse(i.Funcao, i.Quantidade)).ToList(),
            RdoRegras.TotalPessoas(r.Equipe),
            r.ServicosExecutados,
            r.Ocorrencias,
            r.Observacoes,
            r.CriadoPorNome,
            r.CreatedAt,
            r.UpdatedAt);

    // Vazio = padrao; texto que nao e inteiro (ou estoura int) = invalido.
    private static bool LerInteiro(string? texto, int padrao, out int valor)
    {
        if (string.IsNullOrWhiteSpace(texto))
        {
            valor = padrao;
            return true;
        }

        return int.TryParse(texto.Trim(), NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out valor);
    }

    // yyyy-MM-dd, ano entre 2000 e 2100; vazio = ausente.
    private static DateOnly? LerData(string? valor, string campo, Dictionary<string, string[]> erros)
    {
        if (string.IsNullOrWhiteSpace(valor))
        {
            return null;
        }

        if (!DateOnly.TryParseExact(valor.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var data)
            || data.Year is < 2000 or > 2100)
        {
            erros[campo] = [$"{campo} deve estar no formato yyyy-MM-dd (ano entre 2000 e 2100)."];
            return null;
        }

        return data;
    }
}
