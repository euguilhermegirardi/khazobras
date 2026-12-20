/** Espelha `CurvaSPontoResponse` do backend. Percentuais 0-100 com 1 casa; `data` é "yyyy-MM-dd". */
export interface CurvaSPonto {
  data: string;
  /** `null` se nenhuma etapa tem as duas datas previstas. */
  planejado: number | null;
  /** `null` depois de hoje (a linha do real para em hoje). Estimativa: o sistema não guarda histórico de avanço. */
  real: number | null;
}

/** Espelha `CurvaSResponse` (GET /obras/{obraId}/curva-s, só Admin/Master). Sem custo, margem nem R$. */
export interface CurvaSResponse {
  obraId: string;
  /** Data de "hoje" no servidor (yyyy-MM-dd). */
  hoje: string;
  avancoPlanejado: number | null;
  avancoReal: number | null;
  /** Real menos planejado, em pontos percentuais. */
  desvioPontos: number | null;
  etapasSemDatas: number;
  avisos: string[];
  formulasProvisorias: boolean;
  rotuloFormulas: string | null;
  truncado: boolean;
  pontos: CurvaSPonto[];
}
