import type { KpisMes, KpisMesGrafico, KpisResponse } from '@/interfaces/kpis';
import { formatMonthYearShort } from '@/utils/dates';
import { CORTE_AMBAR, CORTE_VERDE } from './constants';

export type Tone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export const NAO_DISPONIVEL = 'n/d';
export const ROTULO_HOJE = 'Hoje';

const percentual = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const indice = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pontos = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'always',
});

/** Percentual com 1 casa ("40,0%"); `null` vira "n/d". */
export function formatPercentualOuNd(valor: number | null): string {
  return valor === null ? NAO_DISPONIVEL : `${percentual.format(valor)}%`;
}

/** SPI/CPI com 2 casas ("0,93"); `null` vira "n/d", nunca 0. */
export function formatIndiceOuNd(valor: number | null): string {
  return valor === null ? NAO_DISPONIVEL : indice.format(valor);
}

/** Desvio em pontos percentuais com sinal ("−2,5 p.p."). */
export function formatPontos(valor: number): string {
  return `${pontos.format(valor).replace('-', '\u2212')} p.p.`;
}

/** Corte provisório: >= 1 verde; 0,9 a < 1 âmbar; abaixo vermelho; sem valor = neutro. */
export function indiceTone(valor: number | null): Tone {
  if (valor === null) return 'neutral';
  if (valor >= CORTE_VERDE) return 'success';
  return valor >= CORTE_AMBAR ? 'warning' : 'danger';
}

export function spiRotulo(spi: number | null): string {
  if (spi === null) return 'Sem avanço planejado ainda';
  if (spi === 1) return 'No prazo';
  return spi > 1 ? 'Adiantado' : 'Atrasado';
}

export function cpiRotulo(cpi: number | null): string {
  if (cpi === null) return 'Sem custo lançado ainda';
  return cpi >= 1 ? 'Dentro do orçamento' : 'Acima do orçamento';
}

/** Desvio de prazo: positivo = atraso. */
export function desvioPrazoTexto(dias: number | null): string {
  if (dias === null) return NAO_DISPONIVEL;
  return `${dias > 0 ? '+' : dias < 0 ? '\u2212' : ''}${Math.abs(dias)} ${Math.abs(dias) === 1 ? 'dia' : 'dias'}`;
}

export function desvioPrazoDica(dias: number | null): string {
  if (dias === null) return 'Sem data prevista ou sem avanço para projetar';
  if (dias === 0) return 'No prazo';
  const unidade = Math.abs(dias) === 1 ? 'dia' : 'dias';
  return dias > 0 ? `atrasado ${dias} ${unidade}` : `adiantado ${Math.abs(dias)} ${unidade}`;
}

/** Desvio de custo ou de prazo: positivo = acima do previsto/atrasado (vermelho); negativo = abaixo/adiantado (verde). */
export function desvioTone(reais: number): Tone {
  if (reais === 0) return 'neutral';
  return reais > 0 ? 'danger' : 'success';
}

/** Obra sem etapas: série vazia. Os KPIs (zeros e "n/d") continuam na tela. */
export function semSerie(r: KpisResponse): boolean {
  return r.serieMensal.length === 0;
}

/** Série da API + rótulo do eixo X ("Hoje" no ponto de hoje) e a marca do ponto de hoje. */
export function serieParaGrafico(serie: KpisMes[], hoje: string): KpisMesGrafico[] {
  return serie.map((m) => {
    const ehHoje = m.mes === hoje;
    return { ...m, ehHoje, rotulo: ehHoje ? ROTULO_HOJE : formatMonthYearShort(m.mes) };
  });
}

/** Texto do `aria-label` do gráfico (leitor de tela): período e valores do ponto de hoje (ou do último). */
export function resumoDoGrafico(serie: KpisMesGrafico[]): string {
  const primeiro = serie[0];
  const ultimo = serie[serie.length - 1];
  if (!primeiro || !ultimo) return 'Sem etapas ainda.';
  const atual = serie.find((p) => p.ehHoje) ?? ultimo;
  return `Gráfico de SPI e CPI por mês, de ${primeiro.rotulo} a ${ultimo.rotulo}. Em ${atual.rotulo}: SPI ${formatIndiceOuNd(atual.spi)}, CPI ${formatIndiceOuNd(atual.cpi)}.`;
}
