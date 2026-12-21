using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;
using KhazObras.Application.Abstractions;
using KhazObras.Application.Relatorios;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using KhazObras.Security.Tests.Fakes;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace KhazObras.Security.Tests.Http;

/// <summary>
/// PDF consolidado final da obra (SPEC secao 7): pipeline HTTP real com repositorios em memoria, o gerador de PDF FALSO (a classe
/// <c>RelatorioConsolidadoPdfNativoTests</c> cobre o adaptador real) e relogio fixo (2026-10-20 12:00 em Sao Paulo).
///
/// Cobre: 401 sem token e com usuario inexistente, 403 do Client (sem corpo e sem tocar em nada), 404 de obra inexistente, ordem
/// (acesso antes de qualquer leitura e de qualquer R2), cabecalhos e nome de arquivo seguro, obra vazia, auditoria so com contagens,
/// limite de 60 fotos, foto indisponivel, teto de bytes, limite de 400 RDOs, isolamento entre obras, ausencia de custo no modelo
/// (com lancamentos de custo semeados), 2 geracoes simultaneas (429 + Retry-After) e timeout (504).
/// O SQL real das leituras ja existe e e coberto pelos testes dos modulos; nenhum metodo de repositorio novo foi criado.
/// </summary>
public sealed class RelatorioConsolidadoTests : IClassFixture<ApiFactory>
{
    private static readonly DateTimeOffset Agora = new(2026, 10, 20, 15, 0, 0, TimeSpan.Zero);

    private readonly ApiFactory _factory;

    public RelatorioConsolidadoTests(ApiFactory factory) => _factory = factory;

    private sealed class RelogioFixo : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Agora;
    }

    /// <summary>Todos os repositorios falsos do cenario (semeados antes de o servidor subir).</summary>
    private sealed class Dados
    {
        public Dados() => Contratos = new FakeContratoRepository(Medicoes);

        public FakeObraRepository Obras { get; } = new();
        public FakeEtapaRepository Etapas { get; } = new();
        public FakeMedicaoRepository Medicoes { get; } = new();
        public FakeContratoRepository Contratos { get; }
        public FakeRelatorioMensalRepository Mensais { get; } = new();
        public FakeRelatorioFotograficoRepository Fotos { get; } = new();
        public FakeProjetoDocumentoRepository Docs { get; } = new();
        public FakeRdoRepository Rdos { get; } = new();
        public FakeEmpresaRepository Empresa { get; } = new();
        public FakeUserRepository Usuarios { get; } = new();
        public FakeUserObraRepository Vinculos { get; } = new();
        public FakeLogAuditoriaRepository Logs { get; } = new();
        public FakeFinanceiroRepository Financeiro { get; } = new();
        public FakeStorageGravador Storage { get; } = new();
        public FakeRelatorioConsolidadoPdf Pdf { get; } = new();

        public Guid ObraId { get; } = Guid.NewGuid();
        public Guid ObraOutraId { get; } = Guid.NewGuid();
        public Guid AdminId { get; } = Guid.NewGuid();
        public Guid ClienteId { get; } = Guid.NewGuid();
    }

    private sealed class Cenario
    {
        public required HttpClient Client { get; init; }
        public required Dados D { get; init; }

        public string Rota => $"/obras/{D.ObraId}/relatorio-consolidado";

        public HttpRequestMessage PedidoAdmin() => Pedido(Rota, UserRole.Admin, D.AdminId);
    }

    private async Task<Cenario> CriarAsync(
        Func<Dados, Task>? semear = null,
        RelatorioConsolidadoLimitador? limitador = null,
        string nomeObra = "Obra Teste")
    {
        var d = new Dados();

        await d.Obras.CreateAsync(NovaObra(d.ObraId, nomeObra));
        await d.Obras.CreateAsync(NovaObra(d.ObraOutraId, "Obra Outra"));
        await d.Usuarios.CreateAsync(NovoUsuario(d.AdminId, "admin@example.com", UserRole.Admin));
        await d.Usuarios.CreateAsync(NovoUsuario(d.ClienteId, "cliente@example.com", UserRole.Client));
        await d.Vinculos.LinkAsync(d.ClienteId, d.ObraId);

        if (semear is not null)
        {
            await semear(d);
        }

        var client = _factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IObraRepository>(d.Obras);
                services.AddSingleton<IEtapaRepository>(d.Etapas);
                services.AddSingleton<IMedicaoRepository>(d.Medicoes);
                services.AddSingleton<IContratoRepository>(d.Contratos);
                services.AddSingleton<IDashboardClienteRepository>(
                    new FakeDashboardClienteRepository(d.Obras, d.Etapas, d.Medicoes, d.Contratos));
                services.AddSingleton<IRelatorioMensalRepository>(d.Mensais);
                services.AddSingleton<IRelatorioFotograficoRepository>(d.Fotos);
                services.AddSingleton<IProjetoDocumentoRepository>(d.Docs);
                services.AddSingleton<IRdoRepository>(d.Rdos);
                services.AddSingleton<IEmpresaRepository>(d.Empresa);
                services.AddSingleton<IFinanceiroLancamentoRepository>(d.Financeiro);
                services.AddSingleton<IUserRepository>(d.Usuarios);
                services.AddSingleton<IUserObraRepository>(d.Vinculos);
                services.AddSingleton<ILogAuditoriaRepository>(d.Logs);
                services.AddSingleton<IStorageService>(d.Storage);
                services.AddSingleton<IRelatorioConsolidadoPdf>(d.Pdf);
                services.AddSingleton<TimeProvider>(new RelogioFixo());
                if (limitador is not null)
                {
                    services.AddSingleton(limitador);
                }
            }))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        return new Cenario { Client = client, D = d };
    }

    // ---------- Acesso: 401, 403, 404 ----------

    [Fact]
    public async Task Sem_token_retorna_401_e_nada_e_lido()
    {
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(Pedido(c.Rota, role: null));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        NadaFoiTocado(c);
    }

    [Fact]
    public async Task Cliente_da_propria_obra_recebe_403_sem_corpo_e_nada_e_lido()
    {
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(Pedido(c.Rota, UserRole.Client, c.D.ClienteId));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(0, response.Content.Headers.ContentLength ?? 0);
        Assert.Equal(string.Empty, await response.Content.ReadAsStringAsync());
        NadaFoiTocado(c);
    }

    [Fact]
    public async Task Obra_inexistente_retorna_404_e_nao_toca_no_R2()
    {
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(
            Pedido($"/obras/{Guid.NewGuid()}/relatorio-consolidado", UserRole.Admin, c.D.AdminId));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        NadaFoiTocado(c);
    }

    [Fact]
    public async Task Token_de_usuario_inexistente_retorna_401_antes_de_R2_e_de_gravar_auditoria()
    {
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(Pedido(c.Rota, UserRole.Admin, Guid.NewGuid()));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        NadaFoiTocado(c);
    }

    private static void NadaFoiTocado(Cenario c)
    {
        Assert.Empty(c.D.Storage.Baixados);
        Assert.Equal(0, c.D.Storage.Uploads);
        Assert.Equal(0, c.D.Pdf.Chamadas);
        Assert.Equal(0, c.D.Rdos.Leituras);
        Assert.Empty(c.D.Logs.Logs);
    }

    // ---------- Resposta e cabecalhos ----------

    [Fact]
    public async Task Admin_recebe_200_com_pdf_e_cabecalhos_de_download_seguro()
    {
        // SemearRicoAsync renomeia a obra para "Edifício Central"; o slug tira o acento e junta com hifen.
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/pdf", response.Content.Headers.ContentType?.MediaType);
        var corpo = await response.Content.ReadAsByteArrayAsync();
        Assert.True(corpo.Length > 0);
        Assert.Equal("%PDF-", System.Text.Encoding.ASCII.GetString(corpo, 0, 5));
        Assert.Equal("no-store", Cabecalho(response, "Cache-Control"));
        Assert.Equal("nosniff", Cabecalho(response, "X-Content-Type-Options"));
        Assert.Equal(
            "attachment; filename=\"relatorio-consolidado-edificio-central-2026-10-20.pdf\"",
            Cabecalho(response, "Content-Disposition"));
    }

    [Fact]
    public async Task Nome_de_obra_hostil_nunca_chega_ao_cabecalho()
    {
        const string hostil = "Edifício \"São João\"\r\nX-Injected: 1 / ..\\ \u202Eevil \u2066x\u2069 ç ñ";
        var c = await CriarAsync(nomeObra: hostil);

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False(response.Headers.Contains("X-Injected"));
        var disposicao = Cabecalho(response, "Content-Disposition");
        Assert.NotNull(disposicao);
        Assert.Matches(new Regex("^attachment; filename=\"relatorio-consolidado-[a-z0-9-]{1,60}-2026-10-20\\.pdf\"$"), disposicao!);
        Assert.DoesNotContain("\r", disposicao);
        Assert.DoesNotContain("\n", disposicao);
        // Comparacao ordinal por char: o Assert.DoesNotContain(string, string) usa cultura (ICU no macOS) e um caractere bidi,
        // por ser "ignoravel", casaria com qualquer texto.
        Assert.False(disposicao.Contains('\u202E'));
        Assert.False(disposicao.Contains('\u2066'));
        Assert.False(disposicao.Contains('\u2069'));
        Assert.DoesNotContain("Edif", disposicao);
    }

    [Fact]
    public async Task Obra_sem_nenhum_dado_gera_200_com_secoes_vazias()
    {
        var c = await CriarAsync();

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var modelo = c.D.Pdf.UltimoModelo!;
        Assert.Equal("Obra Teste", modelo.Capa.NomeObra);
        Assert.Empty(modelo.Etapas);
        Assert.Empty(modelo.Medicoes);
        Assert.Empty(modelo.Contratos);
        Assert.Empty(modelo.RelatoriosMensais);
        Assert.Empty(modelo.Fotos.Grupos);
        Assert.Empty(modelo.Documentos);
        Assert.Empty(modelo.Rdo.Dias);
        Assert.False(modelo.Rdo.Truncado);
        Assert.Equal(0m, modelo.Resumo.AvancoFisicoPercentual);
    }

    [Fact]
    public async Task Master_tambem_gera_e_o_modelo_traz_capa_resumo_e_secoes_do_cliente()
    {
        var c = await CriarAsync(SemearRicoAsync);
        var pedido = Pedido(c.Rota, UserRole.Master, c.D.AdminId);

        using var response = await c.Client.SendAsync(pedido);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var m = c.D.Pdf.UltimoModelo!;
        Assert.Equal("Edifício Central", m.Capa.NomeObra);
        Assert.Equal("Em andamento", m.Capa.Status);
        Assert.Equal("Khaz Engenharia", m.Capa.NomeEmpresa);
        Assert.Equal(new DateOnly(2026, 10, 20), m.Capa.GeradoEm);
        Assert.Equal(1500000.50m, m.Capa.ValorContratado);
        Assert.Equal(2, m.Etapas.Count);
        Assert.Equal("Fundação", m.Etapas[0].Nome);
        Assert.Equal("Concluída", m.Etapas[0].Situacao);
        Assert.Equal(2, m.Medicoes.Count);
        Assert.Equal("NF emitida", m.Medicoes[0].Status);
        Assert.Equal("Pendente de aprovação", m.Medicoes[1].Status);
        Assert.Equal(2, m.Medicoes[0].Itens.Count);
        Assert.Single(m.Contratos);
        Assert.Equal(100000m, m.Contratos[0].TotalPago);
        Assert.Equal(1400000.50m, m.Contratos[0].SaldoAPagar);
        Assert.Equal(100000m, m.Resumo.TotalPago);
        Assert.Single(m.Documentos);
        Assert.Equal("Fundação", m.Documentos[0].Etapa);
        Assert.Equal(3, m.Rdo.Dias.Count);
        Assert.True(m.Rdo.Dias.Zip(m.Rdo.Dias.Skip(1)).All(par => par.First.Data < par.Second.Data));
    }

    [Fact]
    public async Task Capa_do_modelo_traz_o_cliente_da_obra_limpo_e_sem_o_cliente_fica_null()
    {
        // Com cliente: texto livre passa por TextoSeguro (controle e bidi saem, quebra de linha vira espaco, pontas aparadas).
        var comCliente = await CriarAsync(async d =>
        {
            await SemearRicoAsync(d);
            (await d.Obras.GetByIdAsync(d.ObraId))!.ClienteNome = "  Construções \u202ESão\u2069 João\r\nLtda\0  ";
        });

        using var resposta = await comCliente.Client.SendAsync(comCliente.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
        Assert.Equal("Construções São João Ltda", comCliente.D.Pdf.UltimoModelo!.Capa.NomeCliente);

        // Sem cliente (null) e com cliente so de espacos: a capa fica com null (a linha "Cliente" some do PDF).
        foreach (var vazio in new string?[] { null, "   " })
        {
            var semCliente = await CriarAsync(async d =>
            {
                await SemearRicoAsync(d);
                (await d.Obras.GetByIdAsync(d.ObraId))!.ClienteNome = vazio;
            });

            using var respostaVazia = await semCliente.Client.SendAsync(semCliente.PedidoAdmin());

            Assert.Equal(HttpStatusCode.OK, respostaVazia.StatusCode);
            Assert.Null(semCliente.D.Pdf.UltimoModelo!.Capa.NomeCliente);
        }
    }

    [Fact]
    public async Task So_relatorios_mensais_publicados_entram_e_o_markdown_vira_texto_simples()
    {
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var relatorio = Assert.Single(c.D.Pdf.UltimoModelo!.RelatoriosMensais);
        Assert.Equal("Relatório mensal — março de 2026", relatorio.Titulo);
        var texto = string.Join("\n", relatorio.Paragrafos);
        Assert.Contains("Março", texto);
        Assert.Contains("Texto forte", texto);
        Assert.Contains("• item um", texto);
        Assert.DoesNotContain("**", texto);
        Assert.DoesNotContain("#", texto);
        Assert.DoesNotContain("<script", texto);
        Assert.DoesNotContain("RASCUNHO-NAO-PUBLICAR", JsonSerializer.Serialize(c.D.Pdf.UltimoModelo));
    }

    // ---------- Auditoria ----------

    [Fact]
    public async Task Auditoria_grava_so_secoes_e_contagens()
    {
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var log = Assert.Single(c.D.Logs.Logs);
        Assert.Equal("relatorio_consolidado_gerado", log.Acao);
        Assert.Equal("obra", log.Entidade);
        Assert.Equal(c.D.ObraId, log.EntidadeId);
        Assert.Equal(c.D.AdminId, log.UserId);

        using var detalhes = JsonDocument.Parse(log.Detalhes!);
        var raiz = detalhes.RootElement;
        Assert.Equal(
            new[] { "secoes", "totalFotos", "totalRdo" },
            raiz.EnumerateObject().Select(p => p.Name).OrderBy(n => n, StringComparer.Ordinal).ToArray());
        Assert.Equal(
            RelatorioConsolidadoSecoes.Nomes,
            raiz.GetProperty("secoes").EnumerateArray().Select(e => e.GetString()!).ToArray());
        Assert.Equal(3, raiz.GetProperty("totalRdo").GetInt32());
        Assert.Equal(3, raiz.GetProperty("totalFotos").GetInt32());

        // Nada de conteudo: nem nome da obra, nem legenda, nem texto de RDO.
        Assert.DoesNotContain("Edifício", log.Detalhes);
        Assert.DoesNotContain("Legenda", log.Detalhes);
        Assert.DoesNotContain("SERVICO-RDO", log.Detalhes);
    }

    [Fact]
    public async Task Nada_e_gravado_no_R2()
    {
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(0, c.D.Storage.Uploads);
        Assert.Equal(0, c.D.Storage.Exclusoes);
    }

    // ---------- Isolamento e ausencia de custo ----------

    [Fact]
    public async Task Nenhum_dado_de_outra_obra_entra_no_modelo()
    {
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = JsonSerializer.Serialize(c.D.Pdf.UltimoModelo);
        Assert.DoesNotContain("SEGREDO-OBRA-B", json);
        Assert.DoesNotContain(c.D.Storage.Baixados, chave => chave.Contains("obra-b", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Modelo_nao_carrega_custo_nem_margem_mesmo_com_lancamentos_de_custo_semeados()
    {
        var c = await CriarAsync(SemearRicoAsync);

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(2, c.D.Financeiro.TotalLancamentos); // o custo existe no banco falso...
        var json = JsonSerializer.Serialize(c.D.Pdf.UltimoModelo);
        Assert.DoesNotContain("CUSTO-INTERNO-SECRETO", json); // ...e nao aparece no modelo
        Assert.DoesNotContain("777777", json);
        Assert.DoesNotContain("424242", json);
        Assert.DoesNotContain("custo", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("margem", json, StringComparison.OrdinalIgnoreCase);
    }

    // ---------- Fotos ----------

    [Fact]
    public async Task No_maximo_60_fotos_sao_baixadas_e_as_demais_entram_so_como_legenda()
    {
        var c = await CriarAsync(d => SemearFotosAsync(d, 65));

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var baixadas = c.D.Storage.Baixados;
        Assert.Equal(RelatorioConsolidadoLimites.MaxFotos, baixadas.Count);
        Assert.Equal(Enumerable.Range(0, 60).Select(ChaveFoto).ToArray(), baixadas.ToArray()); // em sequencia e na ordem
        var fotos = c.D.Pdf.UltimoModelo!.Fotos;
        Assert.Equal(60, fotos.FotosIncluidas);
        Assert.Equal(5, fotos.FotosAdicionaisNaoIncluidas);
        var todas = fotos.Grupos.SelectMany(g => g.Fotos).ToList();
        Assert.Equal(65, todas.Count);
        Assert.Equal(60, todas.Count(f => f.Situacao == FotoSituacao.Incluida));
        var extras = todas.Where(f => f.Situacao == FotoSituacao.NaoIncluida).ToList();
        Assert.Equal(5, extras.Count);
        Assert.All(extras, f => Assert.Null(f.Imagem));
        Assert.All(extras, f => Assert.False(string.IsNullOrEmpty(f.Legenda)));
    }

    [Fact]
    public async Task Foto_que_falha_ou_e_grande_demais_vira_indisponivel_sem_derrubar_o_pdf()
    {
        var c = await CriarAsync(async d =>
        {
            await SemearFotosAsync(d, 8);
            d.Storage.Falhas.Add(ChaveFoto(2));
            d.Storage.Conteudos[ChaveFoto(5)] = new byte[RelatorioConsolidadoLimites.MaxBytesPorFoto + 1];
        });

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var todas = c.D.Pdf.UltimoModelo!.Fotos.Grupos.SelectMany(g => g.Fotos).ToList();
        Assert.Equal(8, todas.Count);
        Assert.Equal(FotoSituacao.Indisponivel, todas[2].Situacao);
        Assert.Equal(FotoSituacao.Indisponivel, todas[5].Situacao);
        Assert.Null(todas[2].Imagem);
        Assert.Null(todas[5].Imagem);
        Assert.Equal(6, todas.Count(f => f.Situacao == FotoSituacao.Incluida));
        Assert.All(todas.Where(f => f.Situacao == FotoSituacao.Incluida), f => Assert.NotEmpty(f.Imagem!));
        Assert.Equal(8, c.D.Storage.Baixados.Count); // as demais seguem sendo tentadas
        Assert.All(todas, f => Assert.False(string.IsNullOrEmpty(f.Legenda))); // legenda sempre preservada
    }

    [Fact]
    public async Task Fotos_alem_do_orcamento_de_memoria_viram_indisponiveis()
    {
        // 21 fotos de exatamente 4 MB: 20 cabem em 80 MB; a 21a passa do orcamento total.
        var c = await CriarAsync(async d =>
        {
            await SemearFotosAsync(d, 21);
            var grande = ImagensDeTeste.Png(100, 100, RelatorioConsolidadoLimites.MaxBytesPorFoto);
            for (var i = 0; i < 21; i++)
            {
                d.Storage.Conteudos[ChaveFoto(i)] = grande;
            }
        });

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var todas = c.D.Pdf.UltimoModelo!.Fotos.Grupos.SelectMany(g => g.Fotos).ToList();
        Assert.Equal(20, todas.Count(f => f.Situacao == FotoSituacao.Incluida));
        Assert.Equal(FotoSituacao.Indisponivel, todas[20].Situacao);
    }

    [Fact]
    public async Task Gif_nunca_e_embutido_mas_os_demais_formatos_normais_seguem()
    {
        var c = await CriarAsync(async d =>
        {
            await SemearFotosAsync(d, 8);
            d.Storage.Conteudos[ChaveFoto(0)] = ImagensDeTeste.GifQuadroGigante(1, 30_000); // tela 1x1, quadro 30000x30000
            d.Storage.Conteudos[ChaveFoto(1)] = ImagensDeTeste.Gif(100, 100); // GIF normal e pequeno
            d.Storage.Conteudos[ChaveFoto(2)] = ImagensDeTeste.Png(100, 100);
            d.Storage.Conteudos[ChaveFoto(3)] = ImagensDeTeste.Jpeg(100, 100);
            d.Storage.Conteudos[ChaveFoto(4)] = ImagensDeTeste.WebpVp8X(100, 100);
            d.Storage.Conteudos[ChaveFoto(5)] = ImagensDeTeste.WebpVp8L(100, 100);
            d.Storage.Conteudos[ChaveFoto(6)] = ImagensDeTeste.WebpVp8(100, 100);
            // 7: padrao (PNG)
        });

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var todas = c.D.Pdf.UltimoModelo!.Fotos.Grupos.SelectMany(g => g.Fotos).ToList();
        Assert.Equal(FotoSituacao.Indisponivel, todas[0].Situacao);
        Assert.Equal(FotoSituacao.Indisponivel, todas[1].Situacao);
        Assert.Null(todas[0].Imagem);
        Assert.Null(todas[1].Imagem);
        Assert.All(todas.Skip(2), f => Assert.Equal(FotoSituacao.Incluida, f.Situacao));
    }

    [Fact]
    public async Task Foto_com_dimensoes_gigantes_ou_cabecalho_invalido_vira_indisponivel_e_o_pdf_segue()
    {
        // Poucos bytes, muitos pixels (decompression bomb), em cada formato; mais cabecalho truncado e lixo.
        var c = await CriarAsync(async d =>
        {
            await SemearFotosAsync(d, 10);
            d.Storage.Conteudos[ChaveFoto(0)] = ImagensDeTeste.Png(20_000, 20_000);
            d.Storage.Conteudos[ChaveFoto(1)] = ImagensDeTeste.Jpeg(20_000, 20_000);
            d.Storage.Conteudos[ChaveFoto(2)] = ImagensDeTeste.Gif(60_000, 60_000);
            d.Storage.Conteudos[ChaveFoto(3)] = ImagensDeTeste.WebpVp8X(20_000, 20_000);
            d.Storage.Conteudos[ChaveFoto(4)] = ImagensDeTeste.Png(8, 8)[..20]; // truncado
            d.Storage.Conteudos[ChaveFoto(5)] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];
            d.Storage.Conteudos[ChaveFoto(6)] = ImagensDeTeste.Png(9_000, 9_000); // 81 MP: acima da area (limite: 25 MP)
            // 7, 8 e 9: padrao (PNG 100x100)
        });

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var todas = c.D.Pdf.UltimoModelo!.Fotos.Grupos.SelectMany(g => g.Fotos).ToList();
        Assert.Equal(10, todas.Count);
        for (var i = 0; i <= 6; i++)
        {
            Assert.Equal(FotoSituacao.Indisponivel, todas[i].Situacao);
            Assert.Null(todas[i].Imagem);
            Assert.False(string.IsNullOrEmpty(todas[i].Legenda));
        }

        Assert.All(todas.Skip(7), f => Assert.Equal(FotoSituacao.Incluida, f.Situacao));
    }

    // ---------- RDO ----------

    [Fact]
    public async Task Mais_de_400_RDOs_entram_os_400_mais_recentes_em_ordem_crescente_com_nota()
    {
        var inicio = new DateOnly(2024, 1, 1);
        var c = await CriarAsync(d =>
        {
            for (var i = 0; i < 405; i++)
            {
                d.Rdos.Semear(NovoRdo(d.ObraId, inicio.AddDays(i), $"SERVICO-RDO-{i}"));
            }

            return Task.CompletedTask;
        });

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var rdo = c.D.Pdf.UltimoModelo!.Rdo;
        Assert.Equal(400, rdo.Dias.Count);
        Assert.Equal(405, rdo.TotalNaObra);
        Assert.True(rdo.Truncado);
        Assert.Equal(inicio.AddDays(5), rdo.Dias[0].Data); // os 5 mais antigos ficaram de fora
        Assert.Equal(inicio.AddDays(404), rdo.Dias[^1].Data);
        Assert.True(rdo.Dias.Zip(rdo.Dias.Skip(1)).All(par => par.First.Data < par.Second.Data));
    }

    [Fact]
    public async Task Ate_400_RDOs_nao_ha_nota()
    {
        var c = await CriarAsync(d =>
        {
            for (var i = 0; i < 400; i++)
            {
                d.Rdos.Semear(NovoRdo(d.ObraId, new DateOnly(2024, 1, 1).AddDays(i), "x"));
            }

            return Task.CompletedTask;
        });

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        var rdo = c.D.Pdf.UltimoModelo!.Rdo;
        Assert.Equal(400, rdo.Dias.Count);
        Assert.False(rdo.Truncado);
    }

    [Fact]
    public async Task Rdo_traz_clima_condicao_equipe_total_e_textos()
    {
        var c = await CriarAsync(d =>
        {
            var rdo = NovoRdo(d.ObraId, new DateOnly(2026, 10, 15), "Concretagem da laje");
            rdo.ClimaManha = Rdo.ClimaChuvaForte;
            rdo.ClimaTarde = Rdo.ClimaNublado;
            rdo.CondicaoTrabalho = Rdo.CondicaoParcial;
            rdo.Equipe = [new RdoEquipeItem("Pedreiro", 4), new RdoEquipeItem("Servente", 2)];
            d.Rdos.Semear(rdo);
            return Task.CompletedTask;
        });

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        var dia = Assert.Single(c.D.Pdf.UltimoModelo!.Rdo.Dias);
        Assert.Equal("chuva forte", dia.ClimaManha);
        Assert.Equal("nublado", dia.ClimaTarde);
        Assert.Equal("parcial", dia.Condicao);
        Assert.Equal(6, dia.TotalPessoas);
        Assert.Equal(2, dia.Equipe.Count);
        Assert.Equal("Concretagem da laje", dia.ServicosExecutados);
    }

    [Fact]
    public async Task Ocorrencias_e_observacoes_do_RDO_nunca_chegam_ao_gerador_de_pdf()
    {
        const string marcadorOcorrencia = "OCORRENCIA-INTERNA-7731";
        const string marcadorObservacao = "OBSERVACAO-INTERNA-9918";
        var c = await CriarAsync(d =>
        {
            var rdo = NovoRdo(d.ObraId, new DateOnly(2026, 10, 15), "Concretagem da laje");
            rdo.Ocorrencias = marcadorOcorrencia;
            rdo.Observacoes = marcadorObservacao;
            d.Rdos.Semear(rdo);
            return Task.CompletedTask;
        });

        using var response = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = JsonSerializer.Serialize(c.D.Pdf.UltimoModelo);
        Assert.Contains("Concretagem da laje", json); // o RDO entrou...
        Assert.DoesNotContain(marcadorOcorrencia, json); // ...sem as anotacoes internas
        Assert.DoesNotContain(marcadorObservacao, json);
        Assert.DoesNotContain(marcadorOcorrencia, c.D.Logs.Logs.Single().Detalhes);
    }

    // ---------- Concorrencia e tempo ----------

    [Fact]
    public async Task Terceira_geracao_simultanea_recebe_429_com_Retry_After_e_a_vaga_volta_depois()
    {
        var limitador = new RelatorioConsolidadoLimitador(2, TimeSpan.FromMilliseconds(300), TimeSpan.FromSeconds(30));
        var c = await CriarAsync(limitador: limitador);
        using var portao = new ManualResetEventSlim(false);
        c.D.Pdf.Portao = portao;

        var primeira = c.Client.SendAsync(c.PedidoAdmin());
        var segunda = c.Client.SendAsync(c.PedidoAdmin());
        await AguardarAsync(() => c.D.Pdf.EmAndamento == 2);

        using var terceira = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal((HttpStatusCode)429, terceira.StatusCode);
        Assert.Equal("10", Cabecalho(terceira, "Retry-After"));
        Assert.Contains("message", await terceira.Content.ReadAsStringAsync());
        Assert.Equal(2, c.D.Pdf.Chamadas); // a terceira nem chegou a gerar

        portao.Set();
        using var r1 = await primeira;
        using var r2 = await segunda;
        Assert.Equal(HttpStatusCode.OK, r1.StatusCode);
        Assert.Equal(HttpStatusCode.OK, r2.StatusCode);

        using var quarta = await c.Client.SendAsync(c.PedidoAdmin());
        Assert.Equal(HttpStatusCode.OK, quarta.StatusCode);
        Assert.Equal(3, c.D.Logs.Logs.Count); // so as geracoes que terminaram foram auditadas
    }

    [Fact]
    public async Task Geracao_que_passa_do_tempo_retorna_504_sem_auditoria_e_segura_a_vaga_ate_terminar()
    {
        var limitador = new RelatorioConsolidadoLimitador(1, TimeSpan.FromMilliseconds(100), TimeSpan.FromMilliseconds(400));
        var c = await CriarAsync(limitador: limitador);
        using var portao = new ManualResetEventSlim(false);
        c.D.Pdf.Portao = portao;

        using var lenta = await c.Client.SendAsync(c.PedidoAdmin());

        Assert.Equal(HttpStatusCode.GatewayTimeout, lenta.StatusCode);
        Assert.Contains("message", await lenta.Content.ReadAsStringAsync());
        Assert.Empty(c.D.Logs.Logs);

        // O PDF ainda esta sendo gerado: a unica vaga continua ocupada e o proximo pedido recebe 429.
        using var ocupado = await c.Client.SendAsync(c.PedidoAdmin());
        Assert.Equal((HttpStatusCode)429, ocupado.StatusCode);

        portao.Set();
        await AguardarAsync(() => c.D.Pdf.EmAndamento == 0);

        // A vaga volta quando a tarefa abandonada termina (continuacao assincrona): tenta ate abrir.
        var status = HttpStatusCode.TooManyRequests;
        var limiteTentativas = Environment.TickCount64 + 10000;
        while (status != HttpStatusCode.OK && Environment.TickCount64 < limiteTentativas)
        {
            status = await TentarAsync(c);
        }

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Single(c.D.Logs.Logs); // so a geracao que foi entregue
    }

    private static async Task<HttpStatusCode> TentarAsync(Cenario c)
    {
        using var response = await c.Client.SendAsync(c.PedidoAdmin());
        return response.StatusCode;
    }

    // ---------- Sementes ----------

    private static string ChaveFoto(int i) => $"obras/teste/fotos/f{i:D3}.jpg";

    private static async Task SemearFotosAsync(Dados d, int quantidade)
    {
        var relatorioId = Guid.NewGuid();
        await d.Fotos.CreateAsync(new RelatorioFotografico
        {
            Id = relatorioId,
            ObraId = d.ObraId,
            Tipo = "mensal",
            Titulo = "Fotos de marco",
            Competencia = new DateOnly(2026, 3, 1),
            CreatedAt = DateTime.UtcNow
        });

        for (var i = 0; i < quantidade; i++)
        {
            await d.Fotos.AddFotoAsync(new Foto
            {
                Id = Guid.NewGuid(),
                RelatorioFotograficoId = relatorioId,
                StorageKey = ChaveFoto(i),
                DataFoto = new DateOnly(2026, 3, 1).AddDays(i % 28),
                Descricao = $"Legenda {i}",
                Ordem = i,
                CreatedAt = DateTime.UtcNow
            });
        }
    }

    /// <summary>
    /// Obra A rica (nome "Edificio Central"; 2 etapas; 2 medicoes com itens; 1 contrato com 1 pagamento; relatorio mensal publicado e um
    /// rascunho; 3 fotos; 1 documento; 3 RDOs; empresa; 2 lancamentos de CUSTO no Financeiro) e obra B com marcadores "SEGREDO-OBRA-B".
    /// </summary>
    private static async Task SemearRicoAsync(Dados d)
    {
        var obra = (await d.Obras.GetByIdAsync(d.ObraId))!;
        obra.Nome = "Edifício Central";
        obra.Endereco = "Rua das Flores, 100";
        obra.ValorContratado = 1500000.50m;
        obra.DataInicio = new DateOnly(2026, 1, 5);
        obra.DataPrevisaoTermino = new DateOnly(2026, 12, 20);
        obra.Status = ObraStatus.EmAndamento;

        await d.Empresa.UpsertAsync(new Empresa { Nome = "Khaz Engenharia", UpdatedAt = DateTime.UtcNow, UpdatedBy = d.AdminId });

        var fundacao = Guid.NewGuid();
        await d.Etapas.CreateAsync(NovaEtapa(fundacao, d.ObraId, "Fundação", 1, 50m, 100m, "concluida"));
        await d.Etapas.CreateAsync(NovaEtapa(Guid.NewGuid(), d.ObraId, "Estrutura", 2, 50m, 40m, "em_andamento"));

        var m1 = Guid.NewGuid();
        await d.Medicoes.CreateAsync(new Medicao
        {
            Id = m1,
            ObraId = d.ObraId,
            Numero = 1,
            Competencia = new DateOnly(2026, 3, 1),
            ValorTotal = 100000m,
            Status = MedicaoStatus.InvoiceIssued,
            ApprovedAt = new DateTime(2026, 4, 2, 2, 0, 0, DateTimeKind.Utc), // 01/04 23:00 em Sao Paulo
            NfNumber = "NF-123",
            NfIssuedAt = new DateTime(2026, 4, 5, 15, 0, 0, DateTimeKind.Utc),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
            Itens =
            [
                new MedicaoItem { Id = Guid.NewGuid(), MedicaoId = m1, Tipo = ItemTipo.MaoDeObra, Descricao = "Equipe de fundação", Quantidade = 10, ValorUnitario = 5000m, ValorTotal = 50000m },
                new MedicaoItem { Id = Guid.NewGuid(), MedicaoId = m1, Tipo = ItemTipo.Material, Descricao = "Concreto", Quantidade = 50, ValorUnitario = 1000m, ValorTotal = 50000m }
            ]
        });
        await d.Medicoes.CreateAsync(new Medicao
        {
            Id = Guid.NewGuid(),
            ObraId = d.ObraId,
            Numero = 2,
            Competencia = new DateOnly(2026, 4, 1),
            ValorTotal = 50000m,
            Status = MedicaoStatus.PendingApproval,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

        var contratoId = Guid.NewGuid();
        await d.Contratos.CreateAsync(new Contrato
        {
            Id = contratoId,
            ObraId = d.ObraId,
            Numero = "CT-001",
            ValorContratado = 1500000.50m,
            DataAssinatura = new DateOnly(2026, 1, 2),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });
        d.Contratos.SemearPagamento(new Pagamento
        {
            Id = Guid.NewGuid(),
            ContratoId = contratoId,
            ReferenteMedicaoId = m1,
            Valor = 100000m,
            DataPagamento = new DateOnly(2026, 4, 20),
            FormaPagamento = "PIX",
            CreatedAt = DateTime.UtcNow
        });

        await d.Mensais.CreateAsync(new RelatorioMensal
        {
            Id = Guid.NewGuid(),
            ObraId = d.ObraId,
            Competencia = new DateOnly(2026, 3, 1),
            Conteudo = "# Março\n\nTexto **forte** com <script>alert(1)</script> dentro.\n\n- item um\n- item dois",
            Status = "published",
            PublishedAt = DateTime.UtcNow,
            CreatedByUserId = d.AdminId,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });
        await d.Mensais.CreateAsync(new RelatorioMensal
        {
            Id = Guid.NewGuid(),
            ObraId = d.ObraId,
            Competencia = new DateOnly(2026, 4, 1),
            Conteudo = "RASCUNHO-NAO-PUBLICAR",
            Status = "draft",
            CreatedByUserId = d.AdminId,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

        await SemearFotosAsync(d, 3);

        await d.Docs.CreateAsync(new ProjetoDocumento
        {
            Id = Guid.NewGuid(),
            ObraId = d.ObraId,
            EtapaId = fundacao,
            Nome = "Projeto estrutural.pdf",
            StorageKey = "obras/teste/projetos/p1.pdf",
            TipoDocumento = "Estrutural",
            UploadedAt = new DateTime(2026, 2, 10, 12, 0, 0, DateTimeKind.Utc)
        });

        for (var i = 0; i < 3; i++)
        {
            d.Rdos.Semear(NovoRdo(d.ObraId, new DateOnly(2026, 10, 14).AddDays(2 - i), $"SERVICO-RDO-{i}"));
        }

        // Custo interno no Financeiro: nunca pode aparecer no PDF.
        await d.Financeiro.CreateAsync(new FinanceiroLancamento
        {
            Id = Guid.NewGuid(),
            ObraId = d.ObraId,
            Categoria = ItemTipo.Material,
            Descricao = "CUSTO-INTERNO-SECRETO",
            Valor = 777777.77m,
            DataLancamento = new DateOnly(2026, 3, 3),
            MesCompetencia = new DateOnly(2026, 3, 1),
            CreatedByUserId = d.AdminId,
            VisivelCliente = false,
            CreatedAt = DateTime.UtcNow
        });
        await d.Financeiro.CreateAsync(new FinanceiroLancamento
        {
            Id = Guid.NewGuid(),
            ObraId = d.ObraId,
            Categoria = ItemTipo.MaoDeObra,
            Descricao = "Folha",
            Valor = 424242.42m,
            DataLancamento = new DateOnly(2026, 3, 4),
            MesCompetencia = new DateOnly(2026, 3, 1),
            CreatedByUserId = d.AdminId,
            VisivelCliente = true,
            CreatedAt = DateTime.UtcNow
        });

        // Obra B: nada disto pode aparecer no PDF da obra A.
        await d.Etapas.CreateAsync(NovaEtapa(Guid.NewGuid(), d.ObraOutraId, "ETAPA-SEGREDO-OBRA-B", 1, 100m, 10m, "em_andamento"));
        await d.Medicoes.CreateAsync(new Medicao
        {
            Id = Guid.NewGuid(),
            ObraId = d.ObraOutraId,
            Numero = 1,
            Competencia = new DateOnly(2026, 3, 1),
            ValorTotal = 999999.99m,
            Status = MedicaoStatus.Approved,
            NfNumber = "NF-SEGREDO-OBRA-B",
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });
        d.Rdos.Semear(NovoRdo(d.ObraOutraId, new DateOnly(2026, 10, 15), "SEGREDO-OBRA-B"));
        await d.Mensais.CreateAsync(new RelatorioMensal
        {
            Id = Guid.NewGuid(),
            ObraId = d.ObraOutraId,
            Competencia = new DateOnly(2026, 3, 1),
            Conteudo = "MENSAL-SEGREDO-OBRA-B",
            Status = "published",
            PublishedAt = DateTime.UtcNow,
            CreatedByUserId = d.AdminId,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });
        var relatorioB = Guid.NewGuid();
        await d.Fotos.CreateAsync(new RelatorioFotografico
        {
            Id = relatorioB,
            ObraId = d.ObraOutraId,
            Tipo = "mensal",
            Titulo = "SEGREDO-OBRA-B",
            Competencia = new DateOnly(2026, 3, 1),
            CreatedAt = DateTime.UtcNow
        });
        await d.Fotos.AddFotoAsync(new Foto
        {
            Id = Guid.NewGuid(),
            RelatorioFotograficoId = relatorioB,
            StorageKey = "obras/obra-b/fotos/b1.jpg",
            Descricao = "SEGREDO-OBRA-B",
            Ordem = 0,
            CreatedAt = DateTime.UtcNow
        });
        await d.Docs.CreateAsync(new ProjetoDocumento
        {
            Id = Guid.NewGuid(),
            ObraId = d.ObraOutraId,
            Nome = "SEGREDO-OBRA-B.pdf",
            StorageKey = "obras/obra-b/projetos/b1.pdf",
            UploadedAt = DateTime.UtcNow
        });
    }

    private static Obra NovaObra(Guid id, string nome) => new()
    {
        Id = id,
        Nome = nome,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

    private static User NovoUsuario(Guid id, string email, UserRole role) => new()
    {
        Id = id,
        Name = "Usuario",
        Email = email,
        PasswordHash = "x",
        Role = role,
        IsActive = true,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

    private static Etapa NovaEtapa(Guid id, Guid obraId, string nome, int ordem, decimal peso, decimal concluido, string status) => new()
    {
        Id = id,
        ObraId = obraId,
        Nome = nome,
        Ordem = ordem,
        PercentualPeso = peso,
        PercentualConcluido = concluido,
        Status = status,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

    private static Rdo NovoRdo(Guid obraId, DateOnly data, string servicos) => new()
    {
        Id = Guid.NewGuid(),
        ObraId = obraId,
        Data = data,
        ClimaManha = Rdo.ClimaSol,
        ClimaTarde = Rdo.ClimaSol,
        CondicaoTrabalho = Rdo.CondicaoNormal,
        Equipe = [],
        ServicosExecutados = servicos,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

    // ---------- Pedidos e leitura ----------

    private static HttpRequestMessage Pedido(string rota, UserRole? role, Guid? userId = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, rota);
        if (role is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.For(role.Value, userId));
        }

        return request;
    }

    private static string? Cabecalho(HttpResponseMessage response, string nome)
    {
        if (response.Headers.TryGetValues(nome, out var valores))
        {
            return string.Join(",", valores);
        }

        return response.Content.Headers.TryGetValues(nome, out var valoresConteudo) ? string.Join(",", valoresConteudo) : null;
    }

    private static async Task AguardarAsync(Func<bool> condicao, int timeoutMs = 10000)
    {
        var limite = Environment.TickCount64 + timeoutMs;
        while (!condicao())
        {
            if (Environment.TickCount64 > limite)
            {
                throw new TimeoutException("A condicao esperada nao foi atingida a tempo.");
            }

            await Task.Delay(20);
        }
    }
}
