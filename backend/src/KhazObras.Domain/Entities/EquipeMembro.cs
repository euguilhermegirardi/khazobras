using KhazObras.Domain.Enums;

namespace KhazObras.Domain.Entities;

/// <summary>Colaborador fixo da equipe. <c>ValorDiaria</c> e custo interno: nunca vai a resposta de cliente.</summary>
public sealed class EquipeMembro
{
    public Guid Id { get; set; }
    public string Nome { get; set; } = string.Empty;
    public string? Funcao { get; set; }
    public string? Contato { get; set; }
    public decimal? ValorDiaria { get; set; }
    public EquipeMembroStatus Status { get; set; } = EquipeMembroStatus.Ativo;
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
