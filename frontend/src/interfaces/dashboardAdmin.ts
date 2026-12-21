import type { DashboardEtapaStatus } from './dashboard';
import type { ObraStatus } from './obra';

/**
 * Espelha `DashboardAdminResponse` e `ComparativoResponse` do backend (SPEC §6 item 2). Só Admin/Master: traz custo real,
 * margem, SPI, CPI e valor agregado, que NUNCA podem aparecer na visão cliente (regra 7 do CLAUDE.md). Datas
 * "yyyy-MM-dd"; dinheiro como número JSON; enums em PascalCase na resposta.
 */
export type CategoriaCusto = 'MaoDeObra' | 'Material' | 'Equipamento';

export interface DashboardAdminObra {
  id: string;
  nome: string;
  dataInicio: string | null;
  dataPrevisaoTermino: string | null;
  status: ObraStatus;
  /** Nome do contratante informado no cadastro da obra. */
  clienteNome: string | null;
}

export interface DashboardAdminValores {
  valorContratado: number;
  valorMedido: number;
  /** `contratado − medido`; pode ser negativo. */
  valorAMedir: number;
  custoReal: number;
  valorAgregado: number;
  /** `medido − custo real`; pode ser negativa. */
  margemReais: number;
  /** `null` sem medição. */
  margemPercentual: number | null;
}

export interface DashboardAdminIndicadores {
  /** 0 a 100, uma casa. */
  avancoReal: number;
  avancoPlanejado: number;
  /** `null` quando o planejado é 0: a tela mostra "n/d", nunca 0. */
  spi: number | null;
  /** `null` quando o custo real é 0. */
  cpi: number | null;
  etapasSemDatas: number;
}

export interface DashboardAdminPrazo {
  dataInicio: string | null;
  dataPrevisaoTermino: string | null;
  /** Negativo = passou da data; `null` sem previsão. */
  diasRestantes: number | null;
  atrasoDias: number;
  /** Positivo = termina depois da previsão; `null` quando não dá para projetar. */
  desvioProjetadoDias: number | null;
}

export interface CustoCategoria {
  categoria: CategoriaCusto;
  valor: number;
}

/** Um ponto por mês (meses sem dado vêm zerados); `competencia` = dia 1. */
export interface SerieMensalAdmin {
  competencia: string;
  custoReal: number;
  valorMedido: number;
  custoRealAcumulado: number;
  valorMedidoAcumulado: number;
}

/** Ponto do gráfico: a série da API mais o rótulo do eixo ("Mar/26"). */
export interface SerieMensalAdminGrafico extends SerieMensalAdmin {
  rotulo: string;
}

export interface EtapaAdmin {
  etapaId: string;
  nome: string;
  ordem: number;
  /** Interno (só admin). */
  peso: number;
  status: DashboardEtapaStatus;
  percentualConcluido: number;
  /** `null` sem as duas datas previstas. */
  percentualPlanejado: number | null;
  dataInicioPrevista: string | null;
  dataFimPrevista: string | null;
  dataInicioReal: string | null;
  dataFimReal: string | null;
  atrasada: boolean;
}

export interface DashboardAdminResponse {
  obra: DashboardAdminObra;
  valores: DashboardAdminValores;
  indicadores: DashboardAdminIndicadores;
  prazo: DashboardAdminPrazo;
  /** Sempre as três categorias, nesta ordem. */
  custoPorCategoria: CustoCategoria[];
  serieMensal: SerieMensalAdmin[];
  etapas: EtapaAdmin[];
  formulasProvisorias: boolean;
  rotuloFormulas: string | null;
  avisos: string[];
  geradoEm: string;
}

export interface ComparativoObra {
  obraId: string;
  nome: string;
  status: ObraStatus;
  valorContratado: number;
  valorMedido: number;
  custoReal: number;
  margemPercentual: number | null;
  avancoReal: number;
  avancoPlanejado: number;
  spi: number | null;
  cpi: number | null;
  diasRestantes: number | null;
}

export interface ComparativoResponse {
  /** Ordenado por nome. */
  items: ComparativoObra[];
  /** `true` = havia mais de `limite` obras; só as primeiras por nome voltam. */
  truncado: boolean;
  limite: number;
  formulasProvisorias: boolean;
  rotuloFormulas: string | null;
  geradoEm: string;
}

/** Valor do filtro de status no request (snake_case). */
export type ComparativoStatusRequest = 'em_andamento' | 'concluida' | 'pausada';

export interface ComparativoFiltros {
  status?: ComparativoStatusRequest;
  busca?: string;
}
