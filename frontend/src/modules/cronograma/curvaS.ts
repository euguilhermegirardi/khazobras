import type { CurvaSPonto } from '@/interfaces/curvaS';
import { formatDateOnly, formatMonthYearShort } from '@/utils/dates';

type Tone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export const NAO_DISPONIVEL = 'n/d';

/** Até aqui todo mês tem rótulo no eixo X (cabe em 1280); acima, passo fixo de ~10 rótulos. */
const MESES_TODOS_ROTULOS = 12;
const ROTULOS_MAXIMOS = 10;

const percentual = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pontosPercentuais = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

/** "40,0%"; `null` vira "n/d", nunca 0. */
export function formatPercentualCurva(valor: number | null): string {
  return valor === null ? NAO_DISPONIVEL : `${percentual.format(valor)}%`;
}

/** "+20,0 p.p." / "-5,0 p.p."; `null` vira "n/d". */
export function formatDesvio(valor: number | null): string {
  return valor === null ? NAO_DISPONIVEL : `${pontosPercentuais.format(valor)} p.p.`;
}

/** Negativo (real abaixo do planejado) = danger; zero ou mais = success; sem valor = neutro. */
export function desvioTone(valor: number | null): Tone {
  if (valor === null) return 'neutral';
  return valor < 0 ? 'danger' : 'success';
}

/** Dia 1 de um mês (os demais pontos da série, como o de "hoje", não levam rótulo no eixo). */
function isInicioDeMes(data: string): boolean {
  return data.endsWith('-01');
}

/** Datas que recebem rótulo no eixo X: só dias 1, com passo fixo quando a série é longa. */
export function ticksDoEixo(pontos: CurvaSPonto[]): string[] {
  const meses = pontos.filter((ponto) => isInicioDeMes(ponto.data)).map((ponto) => ponto.data);
  const passo = meses.length <= MESES_TODOS_ROTULOS ? 1 : Math.ceil(meses.length / ROTULOS_MAXIMOS);
  return meses.filter((_, i) => i % passo === 0);
}

/** A linha "Hoje" só existe se a data de hoje é um ponto da série (hoje dentro do intervalo). */
export function hojeNaSerie(pontos: CurvaSPonto[], hoje: string): string | null {
  return pontos.some((ponto) => ponto.data === hoje) ? hoje : null;
}

/** "Mar/26" para dia 1; "15/10/2026" para o ponto de hoje (tabela e tooltip). */
export function rotuloDoPonto(data: string): string {
  return isInicioDeMes(data) ? formatMonthYearShort(data) : formatDateOnly(data);
}

/** `aria-label` do gráfico (leitor de tela): período e valores de hoje. */
export function resumoDaCurva(
  pontos: CurvaSPonto[],
  avancoPlanejado: number | null,
  avancoReal: number | null,
): string {
  const primeiro = pontos[0];
  const ultimo = pontos[pontos.length - 1];
  if (!primeiro || !ultimo) return 'Sem etapas com datas para montar a curva.';
  const periodo = `${formatMonthYearShort(primeiro.data)} a ${formatMonthYearShort(ultimo.data)}`;
  return `Curva S, de ${periodo}. Hoje: planejado ${formatPercentualCurva(avancoPlanejado)}, real estimado ${formatPercentualCurva(avancoReal)}.`;
}
