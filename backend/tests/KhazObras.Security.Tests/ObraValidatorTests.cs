using KhazObras.Application.Dtos.Obras;
using KhazObras.Application.Services;
using KhazObras.Application.Validators;
using KhazObras.Domain.Enums;
using Xunit;

namespace KhazObras.Security.Tests;

public sealed class ObraValidatorTests
{
    private readonly UpdateObraRequestValidator _update = new();
    private readonly CreateObraRequestValidator _create = new();

    private static UpdateObraRequest Valido(string? status = "em_andamento", decimal valor = 100m) =>
        new("Obra", "Rua", valor, new DateOnly(2026, 1, 1), new DateOnly(2026, 1, 1), status);

    [Theory]
    [InlineData("em_andamento", ObraStatus.EmAndamento)]
    [InlineData("concluida", ObraStatus.Concluida)]
    [InlineData("pausada", ObraStatus.Pausada)]
    public void TryParseStatus_aceita_os_tres_valores_do_enum(string valor, ObraStatus esperado)
    {
        Assert.True(ObraService.TryParseStatus(valor, out var status));
        Assert.Equal(esperado, status);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("EmAndamento")]
    [InlineData("EM_ANDAMENTO")]
    [InlineData("cancelada")]
    public void TryParseStatus_recusa_qualquer_outro_texto(string? valor)
    {
        Assert.False(ObraService.TryParseStatus(valor, out _));
    }

    [Fact]
    public void Update_valido_passa_e_termino_igual_ao_inicio_e_aceito()
    {
        Assert.True(_update.Validate(Valido()).IsValid);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("invalido")]
    public void Update_exige_status_valido(string? status)
    {
        Assert.False(_update.Validate(Valido(status)).IsValid);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(10.001)]
    public void Update_recusa_valor_invalido(double valor)
    {
        Assert.False(_update.Validate(Valido(valor: (decimal)valor)).IsValid);
    }

    [Fact]
    public void Update_aceita_o_maior_valor_do_NUMERIC_14_2_e_recusa_o_seguinte()
    {
        Assert.True(_update.Validate(Valido(valor: 999999999999.99m)).IsValid);
        Assert.False(_update.Validate(Valido(valor: 1000000000000m)).IsValid);
    }

    [Fact]
    public void Update_recusa_termino_anterior_ao_inicio()
    {
        var request = Valido() with { DataPrevisaoTermino = new DateOnly(2025, 12, 31) };

        Assert.False(_update.Validate(request).IsValid);
    }

    [Fact]
    public void Create_recusa_endereco_longo_e_valor_acima_do_schema()
    {
        Assert.False(_create.Validate(new CreateObraRequest("Obra", new string('e', 256), 10m, null, null)).IsValid);
        Assert.False(_create.Validate(new CreateObraRequest("Obra", null, 1000000000000m, null, null)).IsValid);
        Assert.True(_create.Validate(new CreateObraRequest("Obra", new string('e', 255), 10m, null, null)).IsValid);
    }

    [Fact]
    public void Update_com_nome_nulo_nao_lanca_e_falha()
    {
        var request = Valido() with { Nome = null };

        Assert.False(_update.Validate(request).IsValid);
    }
}
