/**
 * KPIs da obra (SPEC §6 item 19: SPI/CPI), Admin e Master. Espelha `KpisResponse` do backend. Traz custo real e valor
 * agregado: nunca chega ao cliente. Percentuais 0..100 (1 casa), SPI/CPI com 2 casas; `null` = "n/d" (nunca zero).
 */
export interface KpisPrazo {
  avancoPlanejado: number;
  avancoReal: number;
  spi: number | null;
  /** Avanço real − planejado, em pontos percentuais. */
  desvioPontos: number;
  inicioPrevisto: string | null;
  fimPrevisto: string | null;
  fimProjetado: string | null;
  /** Positivo = atraso; negativo = adiantado. */
  desvioPrazoDias: number | null;
}

export interface KpisCusto {
  valorContratado: number;
  /** EV: avanço real × contratado. */
  valorAgregado: number;
  /** AC: soma dos lançamentos do financeiro. */
  custoReal: number;
  cpi: number | null;
  /** Custo real − valor agregado (positivo = acima do previsto). */
  desvioCusto: number;
}

/** Dia 1 de cada mês (`yyyy-MM-01`) e o ponto de hoje (data de hoje). Avanços do passado são ESTIMADOS. */
export interface KpisMes {
  mes: string;
  avancoPlanejado: number | null;
  avancoReal: number | null;
  spi: number | null;
  custoRealAcumulado: number;
  valorAgregado: number | null;
  cpi: number | null;
}

/** Ponto da série já com o rótulo do eixo X e a marca do ponto de hoje (montado no front). */
export interface KpisMesGrafico extends KpisMes {
  rotulo: string;
  ehHoje: boolean;
}

export interface KpisResponse {
  obraId: string;
  hoje: string;
  prazo: KpisPrazo;
  custo: KpisCusto;
  serieMensal: KpisMes[];
  truncado: boolean;
  limiteMeses: number;
  avisos: string[];
  formulasProvisorias: boolean;
  rotuloFormulas: string | null;
}
