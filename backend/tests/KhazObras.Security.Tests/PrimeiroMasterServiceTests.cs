using KhazObras.Application.Abstractions;
using KhazObras.Application.Services;
using KhazObras.Domain.Entities;
using KhazObras.Domain.Enums;
using KhazObras.Infrastructure.Security;
using KhazObras.Security.Tests.Fakes;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>
/// Logica da ferramenta que cria o primeiro Master (tools/ResetMasterPassword --criar):
/// so cria se nao houver nenhum Master, com as mesmas regras de usuario e o mesmo hash do login.
/// </summary>
public sealed class PrimeiroMasterServiceTests
{
    private const string SenhaBoa = "SenhaForte123";

    private readonly FakeUserRepository _users = new();
    private readonly IPasswordHasher _hasher = new PasswordHasherAdapter();

    private PrimeiroMasterService CriarServico() => new(_users, _hasher);

    private async Task SemearAsync(UserRole role, bool ativo, string email)
    {
        await _users.CreateAsync(new User
        {
            Id = Guid.NewGuid(),
            Name = "Existente",
            Email = email,
            PasswordHash = "x",
            Role = role,
            IsActive = ativo,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });
    }

    [Fact]
    public async Task Sem_master_cria_usuario_master_ativo_com_hash_do_login()
    {
        var resultado = await CriarServico().CriarAsync("Fulano de Tal", "fulano@exemplo.com", SenhaBoa);

        Assert.Equal(PrimeiroMasterStatus.Criado, resultado.Status);
        var criado = await _users.GetByEmailAsync("fulano@exemplo.com");
        Assert.NotNull(criado);
        Assert.Equal(UserRole.Master, criado!.Role);
        Assert.True(criado.IsActive);
        Assert.Null(criado.InvitedByUserId);
        Assert.NotEqual(SenhaBoa, criado.PasswordHash);
        Assert.True(_hasher.Verify(criado.PasswordHash, SenhaBoa));
    }

    [Fact]
    public async Task Admin_e_client_existentes_nao_impedem_a_criacao()
    {
        await SemearAsync(UserRole.Admin, true, "admin@exemplo.com");
        await SemearAsync(UserRole.Client, true, "cliente@exemplo.com");

        var resultado = await CriarServico().CriarAsync("Fulano", "fulano@exemplo.com", SenhaBoa);

        Assert.Equal(PrimeiroMasterStatus.Criado, resultado.Status);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Com_master_existente_ativo_ou_nao_recusa_e_nao_cria_nada(bool ativo)
    {
        await SemearAsync(UserRole.Master, ativo, "master@exemplo.com");

        var servico = CriarServico();
        var resultado = await servico.CriarAsync("Outro", "outro@exemplo.com", SenhaBoa);

        Assert.True(await servico.ExisteMasterAsync());
        Assert.Equal(PrimeiroMasterStatus.JaExisteMaster, resultado.Status);
        Assert.Null(await _users.GetByEmailAsync("outro@exemplo.com"));
    }

    [Theory]
    [InlineData("Aa1")]
    [InlineData("semmaiuscula1")]
    [InlineData("SEMMINUSCULA1")]
    [InlineData("SemNumeroAqui")]
    [InlineData("")]
    public async Task Senha_fora_das_regras_do_sistema_e_invalida_e_nao_cria(string senha)
    {
        var resultado = await CriarServico().CriarAsync("Fulano", "fulano@exemplo.com", senha);

        Assert.Equal(PrimeiroMasterStatus.Invalido, resultado.Status);
        Assert.NotEmpty(resultado.Erros);
        Assert.Null(await _users.GetByEmailAsync("fulano@exemplo.com"));
    }

    [Fact]
    public async Task Senha_acima_do_maximo_e_invalida()
    {
        var senha = "Aa1" + new string('x', SenhaMaximaMais1());

        var resultado = await CriarServico().CriarAsync("Fulano", "fulano@exemplo.com", senha);

        Assert.Equal(PrimeiroMasterStatus.Invalido, resultado.Status);
    }

    private static int SenhaMaximaMais1() => KhazObras.Application.Validators.SenhaRegras.Maxima - 2;

    [Theory]
    [InlineData("", "fulano@exemplo.com")]
    [InlineData("Fulano", "")]
    [InlineData("Fulano", "isso-nao-e-email")]
    public async Task Nome_ou_email_invalidos_nao_criam(string nome, string email)
    {
        var resultado = await CriarServico().CriarAsync(nome, email, SenhaBoa);

        Assert.Equal(PrimeiroMasterStatus.Invalido, resultado.Status);
        Assert.Empty(await _users.GetAllAsync());
    }

    [Fact]
    public async Task Nome_com_mais_de_150_e_email_com_mais_de_255_caracteres_sao_invalidos()
    {
        var nomeLongo = new string('N', 151);
        var emailLongo = new string('e', 250) + "@x.com";

        Assert.Equal(PrimeiroMasterStatus.Invalido,
            (await CriarServico().CriarAsync(nomeLongo, "fulano@exemplo.com", SenhaBoa)).Status);
        Assert.Equal(PrimeiroMasterStatus.Invalido,
            (await CriarServico().CriarAsync("Fulano", emailLongo, SenhaBoa)).Status);
        Assert.Empty(await _users.GetAllAsync());
    }

    [Fact]
    public async Task Email_ja_usado_por_outro_perfil_devolve_duplicado()
    {
        await SemearAsync(UserRole.Admin, true, "mesmo@exemplo.com");

        var resultado = await CriarServico().CriarAsync("Fulano", "mesmo@exemplo.com", SenhaBoa);

        Assert.Equal(PrimeiroMasterStatus.EmailDuplicado, resultado.Status);
    }

    [Fact]
    public async Task Mensagens_de_erro_nunca_repetem_a_senha()
    {
        const string senhaFraca = "fraca";

        var resultado = await CriarServico().CriarAsync("", "isso-nao-e-email", senhaFraca);

        Assert.All(resultado.Erros, erro => Assert.DoesNotContain(senhaFraca, erro, StringComparison.OrdinalIgnoreCase));
    }
}
