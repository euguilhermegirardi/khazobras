namespace KhazObras.Domain.Entities;

/// <summary>Dados da empresa. Existe no maximo uma linha (id = 1, garantido por CHECK no schema 009).</summary>
public sealed class Empresa
{
    public string Nome { get; set; } = string.Empty;
    public string? CnpjCpf { get; set; }
    public string? EngenheiroResponsavel { get; set; }
    public string? Crea { get; set; }
    public string? Telefone { get; set; }
    public string? Email { get; set; }
    public string? Endereco { get; set; }
    public DateTime UpdatedAt { get; set; }
    public Guid UpdatedBy { get; set; }
}
