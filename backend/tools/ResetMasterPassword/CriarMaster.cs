// Modo --criar da ferramenta: cria o PRIMEIRO Master quando o banco ainda nao tem nenhum.
// Uso (a partir de backend/):
//   dotnet run --project tools/ResetMasterPassword -- --criar --nome "<nome>" --email "<email>"
// - Connection string SO da variavel de ambiente ConnectionStrings__Postgres (nunca de arquivo).
// - Senha digitada sem eco (duas vezes) ou, sem terminal, da variavel de ambiente MASTER_SENHA.
//   Nunca por argumento de linha de comando. A senha e o hash nunca sao impressos.
// - Recusa se ja existir qualquer Master (use o reset). Mensagens em portugues, sem stack trace.
using System.Text;
using KhazObras.Application.Services;
using KhazObras.Infrastructure.Persistence;
using KhazObras.Infrastructure.Repositories;
using KhazObras.Infrastructure.Security;
using Microsoft.Extensions.Configuration;

internal static class CriarMaster
{
    public static async Task<int> ExecutarAsync(string[] args)
    {
        var nome = ValorDe(args, "--nome");
        var email = ValorDe(args, "--email");
        if (string.IsNullOrWhiteSpace(nome) || string.IsNullOrWhiteSpace(email))
        {
            Console.Error.WriteLine("Informe --nome e --email. Exemplo: dotnet run --project tools/ResetMasterPassword -- --criar --nome \"Fulano de Tal\" --email fulano@exemplo.com");
            return 1;
        }

        // So variaveis de ambiente: nenhum appsettings (versionado ou nao) entra neste modo.
        var configuration = new ConfigurationBuilder().AddEnvironmentVariables().Build();
        if (string.IsNullOrWhiteSpace(configuration.GetConnectionString("Postgres")))
        {
            Console.Error.WriteLine("Variavel de ambiente ConnectionStrings__Postgres nao definida (nem o banco alvo). Defina-a e rode de novo.");
            return 1;
        }

        try
        {
            var service = new PrimeiroMasterService(
                new UserRepository(new NpgsqlConnectionFactory(configuration)),
                new PasswordHasherAdapter());

            if (await service.ExisteMasterAsync())
            {
                Console.Error.WriteLine("Ja existe um usuario Master neste banco. Para trocar a senha dele use o reset: dotnet run --project tools/ResetMasterPassword -- <e-mail>");
                return 1;
            }

            var senha = LerSenha(configuration["MASTER_SENHA"], out var erroSenha);
            if (senha is null)
            {
                Console.Error.WriteLine(erroSenha);
                return 1;
            }

            var resultado = await service.CriarAsync(nome, email, senha);
            switch (resultado.Status)
            {
                case PrimeiroMasterStatus.Criado:
                    Console.WriteLine($"Master criado: {email.Trim()}. Entre no sistema e troque a senha em Administracao.");
                    return 0;
                case PrimeiroMasterStatus.JaExisteMaster:
                    Console.Error.WriteLine("Ja existe um usuario Master neste banco. Use o reset.");
                    return 1;
                case PrimeiroMasterStatus.EmailDuplicado:
                    Console.Error.WriteLine("Ja existe um usuario com este e-mail.");
                    return 1;
                default:
                    Console.Error.WriteLine("Dados invalidos:");
                    foreach (var erro in resultado.Erros)
                    {
                        Console.Error.WriteLine("- " + erro);
                    }

                    return 1;
            }
        }
        catch (Exception ex)
        {
            // Sem mensagem da excecao nem stack trace: podem conter host, usuario ou dados.
            Console.Error.WriteLine($"Falha ao acessar o banco ({ex.GetType().Name}). Confira ConnectionStrings__Postgres, a rede e o SSL Mode.");
            return 1;
        }
    }

    private static string? ValorDe(string[] args, string opcao)
    {
        var indice = Array.IndexOf(args, opcao);
        return indice >= 0 && indice + 1 < args.Length ? args[indice + 1] : null;
    }

    /// <summary>Senha da variavel MASTER_SENHA (se definida) ou digitada sem eco, duas vezes.</summary>
    private static string? LerSenha(string? deVariavel, out string? erro)
    {
        erro = null;
        if (!string.IsNullOrEmpty(deVariavel))
        {
            return deVariavel;
        }

        if (Console.IsInputRedirected)
        {
            erro = "Sem terminal interativo: defina a variavel de ambiente MASTER_SENHA ou rode num terminal.";
            return null;
        }

        var senha = LerOculto("Senha do Master (min. 8, maiuscula, minuscula e numero): ");
        var confirmacao = LerOculto("Repita a senha: ");
        if (!string.Equals(senha, confirmacao, StringComparison.Ordinal))
        {
            erro = "As senhas nao conferem.";
            return null;
        }

        return senha;
    }

    private static string LerOculto(string prompt)
    {
        Console.Write(prompt);
        var buffer = new StringBuilder();
        while (true)
        {
            var tecla = Console.ReadKey(intercept: true);
            if (tecla.Key == ConsoleKey.Enter)
            {
                Console.WriteLine();
                return buffer.ToString();
            }

            if (tecla.Key == ConsoleKey.Backspace)
            {
                if (buffer.Length > 0)
                {
                    buffer.Length--;
                }

                continue;
            }

            if (!char.IsControl(tecla.KeyChar))
            {
                buffer.Append(tecla.KeyChar);
            }
        }
    }
}
