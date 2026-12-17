namespace KhazObras.Domain.Entities;

/// <summary>
/// Linha da listagem geral de auditoria: o registro de <c>log_auditoria</c> com o nome e o e-mail de quem agiu
/// (LEFT JOIN em users; so essas duas colunas, nunca hash nem outro dado do usuario). Usuario nulo/removido = campos nulos.
/// </summary>
public sealed class LogAuditoriaItem
{
    public Guid Id { get; set; }
    public Guid? UserId { get; set; }
    public string? UsuarioNome { get; set; }
    public string? UsuarioEmail { get; set; }
    public string Acao { get; set; } = string.Empty;
    public string Entidade { get; set; } = string.Empty;
    public Guid? EntidadeId { get; set; }

    /// <summary>JSON cru como guardado (<c>detalhes::text</c>); a mascara de dados sensiveis e aplicada na leitura, no service.</summary>
    public string? Detalhes { get; set; }

    public DateTime CreatedAt { get; set; }
}
