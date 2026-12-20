import type {
  RentabilidadeResponse,
  RentabilidadeSerieMes,
  RentabilidadeSerieMesGrafico,
} from '@/interfaces/rentabilidade';
import { formatMonthYearShort } from '@/utils/dates';
import { formatCurrency } from '@/utils/format';

export type Tone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export const NAO_DISPONIVEL = 'n/d';

const percentual = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Percentual com 1 casa ("40,0%"); `null` vira "n/d". */
export function formatPercentualOuNd(valor: number | null): string {
  return valor === null ? NAO_DISPONIVEL : `${percentual.format(valor)}%`;
}

/** Dinheiro; `null` vira "n/d", nunca R$ 0,00. */
export function formatCurrencyOuNd(valor: number | null): string {
  return valor === null ? NAO_DISPONIVEL : formatCurrency(valor);
}

/** Margem: negativa = danger, positiva = success, zero ou sem valor = neutro. */
export function margemTone(reais: number | null): Tone {
  if (reais === null || reais === 0) return 'neutral';
  return reais < 0 ? 'danger' : 'success';
}

/** Obra sem movimento: sem série, sem custo e sem receita medida. */
export function semMovimento(r: RentabilidadeResponse): boolean {
  return r.serieMensal.length === 0 && r.custo.custoReal === 0 && r.receita.valorMedido === 0;
}

/** Série da API + rótulo do eixo X. */
export function serieParaGrafico(serie: RentabilidadeSerieMes[]): RentabilidadeSerieMesGrafico[] {
  return serie.map((m) => ({ ...m, rotulo: formatMonthYearShort(m.mes) }));
}

/** Texto do `aria-label` do gráfico (leitor de tela): período e totais finais. */
export function resumoDoGrafico(serie: RentabilidadeSerieMesGrafico[]): string {
  const primeiro = serie[0];
  const ultimo = serie[serie.length - 1];
  if (!primeiro || !ultimo) return 'Sem lançamentos nem medições.';
  const periodo = primeiro.mes === ultimo.mes ? primeiro.rotulo : `${primeiro.rotulo} a ${ultimo.rotulo}`;
  return `Gráfico de receita medida e custo real por mês, de ${periodo}. Até ${ultimo.rotulo}: receita medida ${formatCurrency(ultimo.receitaMedidaAcumulada)}, custo real ${formatCurrency(ultimo.custoRealAcumulado)}, margem ${formatCurrency(ultimo.margemAcumulada)}.`;
}
