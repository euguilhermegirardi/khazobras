/**
 * Espelha `RentabilidadeResponse` do backend (SPEC §6 item 10). Só Admin/Master: traz receita, custo real, margem e
 * valor recebido, que NUNCA podem aparecer na visão cliente (regra 7 do CLAUDE.md). Dinheiro com 2 casas, percentuais
 * com 1; margens e saldo podem ser negativos; `null` = "n/d", nunca 0. Enums em PascalCase na resposta.
 */
export type CategoriaCustoRentabilidade = 'MaoDeObra' | 'Material' | 'Equipamento';

export interface RentabilidadeReceita {
  valorContratado: number;
  valorMedido: number;
  valorFaturado: number;
  /** `null` quando o backend ainda não tem a informação. */
  valorRecebido: number | null;
  /** `contratado − medido`; negativo = medido acima do contratado. */
  saldoAMedir: number;
}

export interface RentabilidadeCustoCategoria {
  categoria: CategoriaCustoRentabilidade;
  valor: number;
  percentualDoCusto: number | null;
  percentualDaReceita: number | null;
}

export interface RentabilidadeCusto {
  custoReal: number;
  custoPorCategoria: RentabilidadeCustoCategoria[];
}

export interface RentabilidadeMargem {
  margemReais: number;
  margemPercentual: number | null;
  margemDeCaixaReais: number | null;
}

export interface RentabilidadeProjecao {
  avancoReal: number;
  custoEstimadoNoTermino: number | null;
  margemProjetadaReais: number | null;
  margemProjetadaPercentual: number | null;
}

/** Um ponto por mês; `mes` = "yyyy-MM-01". */
export interface RentabilidadeSerieMes {
  mes: string;
  receitaMedida: number;
  custoReal: number;
  margem: number;
  receitaMedidaAcumulada: number;
  custoRealAcumulado: number;
  margemAcumulada: number;
}

/** Ponto do gráfico: a série da API mais o rótulo do eixo ("Mar/26"). */
export interface RentabilidadeSerieMesGrafico extends RentabilidadeSerieMes {
  rotulo: string;
}

export interface RentabilidadeResponse {
  obraId: string;
  hoje: string;
  receita: RentabilidadeReceita;
  custo: RentabilidadeCusto;
  margem: RentabilidadeMargem;
  projecao: RentabilidadeProjecao;
  serieMensal: RentabilidadeSerieMes[];
  truncado: boolean;
  limiteMeses: number;
  avisos: string[];
  formulasProvisorias: boolean;
  rotuloFormulas: string | null;
}
