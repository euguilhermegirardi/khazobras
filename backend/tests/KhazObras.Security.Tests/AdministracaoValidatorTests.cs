using KhazObras.Application.Dtos.Administracao;
using KhazObras.Application.Dtos.Users;
using KhazObras.Application.Validators;
using Xunit;

namespace KhazObras.Security.Tests;

/// <summary>Validators da Administracao e da troca de senha: corpo vazio vira 400 (nunca excecao) e regras de borda.</summary>
public sealed class AdministracaoValidatorTests
{
    [Fact]
    public async Task Empresa_com_todos_os_campos_nulos_e_invalida_sem_lancar_excecao()
    {
        var result = await new SaveEmpresaRequestValidator().ValidateAsync(new SaveEmpresaRequest(null, null, null, null, null, null, null));

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "Nome");
        Assert.Single(result.Errors);
    }

    [Theory]
    [InlineData("12345678909", true)]
    [InlineData("123.456.789-09", true)]
    [InlineData("12345678000195", true)]
    [InlineData("12.345.678/0001-95", true)]
    [InlineData("12 345 678 0001 95", true)]
    [InlineData("", true)]
    [InlineData(null, true)]
    [InlineData("1234567890", false)]
    [InlineData("123456789012", false)]
    [InlineData("1234567890A", false)]
    [InlineData("١٢٣٤٥٦٧٨٩٠١", false)] // digitos arabe-indicos nao contam
    public async Task Empresa_cnpj_cpf_exige_11_ou_14_digitos(string? documento, bool valido)
    {
        var request = new SaveEmpresaRequest("Khaz", documento, null, null, null, null, null);

        var result = await new SaveEmpresaRequestValidator().ValidateAsync(request);

        Assert.Equal(valido, result.IsValid);
    }

    [Theory]
    [InlineData("12345678\n000195")]
    [InlineData("12345678\r000195")]
    [InlineData("12345678\t000195")]
    [InlineData("12345678000195\n")]
    [InlineData("\n12345678000195")]
    public async Task Empresa_cnpj_cpf_recusa_caractere_de_controle_mesmo_entre_digitos(string documento)
    {
        var result = await new SaveEmpresaRequestValidator().ValidateAsync(new SaveEmpresaRequest("Khaz", documento, null, null, null, null, null));

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "CnpjCpf");
    }

    [Theory]
    [InlineData("a@x.com\r\nBcc: b@x.com")]
    [InlineData("a@x.com\n")]
    [InlineData("a@\tx.com")]
    [InlineData("a@x.com\0")]
    public async Task Empresa_email_recusa_caractere_de_controle(string email)
    {
        var result = await new SaveEmpresaRequestValidator().ValidateAsync(new SaveEmpresaRequest("Khaz", null, null, null, null, email, null));

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "Email");
    }

    [Fact]
    public async Task Empresa_email_valido_continua_aceito()
    {
        var result = await new SaveEmpresaRequestValidator().ValidateAsync(new SaveEmpresaRequest("Khaz", null, null, null, null, "contato@khaz.com.br", null));

        Assert.True(result.IsValid);
    }

    [Fact]
    public async Task Equipe_com_todos_os_campos_nulos_e_invalida_sem_lancar_excecao()
    {
        var criar = await new CreateEquipeMembroRequestValidator().ValidateAsync(new CreateEquipeMembroRequest(null, null, null, null, null));
        var atualizar = await new UpdateEquipeMembroRequestValidator().ValidateAsync(new UpdateEquipeMembroRequest(null, null, null, null, null));

        Assert.Contains(criar.Errors, e => e.PropertyName == "Nome");
        Assert.DoesNotContain(criar.Errors, e => e.PropertyName == "Status"); // opcional no POST
        Assert.Contains(atualizar.Errors, e => e.PropertyName == "Nome");
        Assert.Contains(atualizar.Errors, e => e.PropertyName == "Status"); // obrigatorio no PUT
    }

    [Theory]
    [InlineData(0, true)]
    [InlineData(0.01, true)]
    [InlineData(150.5, true)]
    [InlineData(9999999999.99, true)]
    [InlineData(-0.01, false)]
    [InlineData(10.001, false)]
    [InlineData(10000000000.00, false)]
    public async Task Equipe_valor_da_diaria_aceita_ate_2_casas_entre_zero_e_o_limite_do_schema(double valor, bool valido)
    {
        var request = new CreateEquipeMembroRequest("Joao", null, null, (decimal)valor, null);

        var result = await new CreateEquipeMembroRequestValidator().ValidateAsync(request);

        Assert.Equal(valido, result.IsValid);
    }

    [Fact]
    public async Task Troca_de_senha_usa_a_mesma_regra_do_cadastro_de_usuario()
    {
        var fracas = new[] { "curta1A", "semmaiuscula1", "SEMMINUSCULA1", "SemNumeroAqui" };

        foreach (var senha in fracas)
        {
            var cadastro = await new CreateUserRequestValidator().ValidateAsync(new CreateUserRequest("N", "a@example.com", senha, "client"));
            var troca = await new ChangePasswordRequestValidator().ValidateAsync(new ChangePasswordRequest("Atual1234", senha));

            Assert.False(cadastro.IsValid, senha);
            Assert.False(troca.IsValid, senha);
            // Mesmas mensagens do cadastro.
            var mensagensCadastro = cadastro.Errors.Where(e => e.PropertyName == "Password").Select(e => e.ErrorMessage).Order().ToList();
            var mensagensTroca = troca.Errors.Where(e => e.PropertyName == "NovaSenha").Select(e => e.ErrorMessage).Order().ToList();
            Assert.Equal(mensagensCadastro, mensagensTroca);
        }
    }

    [Fact]
    public async Task Cadastro_e_troca_de_senha_compartilham_o_mesmo_teto_de_256_caracteres()
    {
        var noLimite = "Aa1" + new string('x', 253);
        var acima = noLimite + "x";

        Assert.True((await new CreateUserRequestValidator().ValidateAsync(new CreateUserRequest("N", "a@example.com", noLimite, "client"))).IsValid);
        Assert.True((await new ChangePasswordRequestValidator().ValidateAsync(new ChangePasswordRequest("Atual1234", noLimite))).IsValid);

        var cadastro = await new CreateUserRequestValidator().ValidateAsync(new CreateUserRequest("N", "a@example.com", acima, "client"));
        var troca = await new ChangePasswordRequestValidator().ValidateAsync(new ChangePasswordRequest("Atual1234", acima));

        Assert.False(cadastro.IsValid);
        Assert.False(troca.IsValid);
        Assert.Equal(
            cadastro.Errors.Where(e => e.PropertyName == "Password").Select(e => e.ErrorMessage).ToList(),
            troca.Errors.Where(e => e.PropertyName == "NovaSenha").Select(e => e.ErrorMessage).ToList());
        // Uma unica mensagem de teto (a regra nao esta duplicada).
        Assert.Single(troca.Errors, e => e.PropertyName == "NovaSenha");
    }

    [Fact]
    public async Task Troca_de_senha_com_campos_nulos_e_invalida_sem_lancar_excecao()
    {
        var result = await new ChangePasswordRequestValidator().ValidateAsync(new ChangePasswordRequest(null, null));

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "SenhaAtual");
        Assert.Contains(result.Errors, e => e.PropertyName == "NovaSenha");
    }

    [Fact]
    public async Task Troca_de_senha_exige_nova_diferente_da_atual_e_aceita_a_valida()
    {
        var igual = await new ChangePasswordRequestValidator().ValidateAsync(new ChangePasswordRequest("Senha1234", "Senha1234"));
        var ok = await new ChangePasswordRequestValidator().ValidateAsync(new ChangePasswordRequest("Senha1234", "Senha12345"));

        Assert.False(igual.IsValid);
        Assert.Contains(igual.Errors, e => e.PropertyName == "NovaSenha");
        Assert.True(ok.IsValid);
    }
}
