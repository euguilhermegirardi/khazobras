import type { DashboardAdminPrazo, SerieMensalAdmin, SerieMensalAdminGrafico } from '@/interfaces/dashboardAdmin';
import { formatMonthYearShort } from '@/utils/dates';
import { formatCurrency } from '@/utils/format';

type Tone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export const NAO_DISPONIVEL = 'n/d';

const indice = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percentual = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** SPI e CPI com 2 casas ("1,40"); `null` (denominador zero) vira "n/d", nunca 0. */
export function formatIndice(valor: number | null): string {
  return valor === null ? NAO_DISPONIVEL : indice.format(valor);
}

/** Percentual com 1 casa ("40,0%"); `null` vira "n/d". */
export function formatPercentualOuNd(valor: number | null): string {
  return valor === null ? NAO_DISPONIVEL : `${percentual.format(valor)}%`;
}

/**
 * Cor do SPI/CPI: >= 1 no prazo/no orçamento (success), de 0,9 a menos de 1 atenção (warning), abaixo disso
 * danger. Os cortes são provisórios, como as fórmulas; sem valor = neutro.
 */
export function indiceTone(valor: number | null): Tone {
  if (valor === null) return 'neutral';
  if (valor >= 1) return 'success';
  if (valor >= 0.9) return 'warning';
  return 'danger';
}

/** Margem negativa = prejuízo (danger); sem medição = neutro. */
export function margemTone(reais: number, percentualMargem: number | null): Tone {
  if (percentualMargem === null) return 'neutral';
  return reais < 0 ? 'danger' : 'success';
}

function dias(n: number): string {
  return `${n} ${n === 1 ? 'dia' : 'dias'}`;
}

export interface PrazoLinha {
  rotulo: string;
  valor: string;
  tone: Tone;
}

/** Linhas do bloco "Prazo": dias restantes, atraso e desvio projetado (ritmo constante). */
export function linhasDoPrazo(prazo: DashboardAdminPrazo): PrazoLinha[] {
  const restantes = prazo.diasRestantes;
  const desvio = prazo.desvioProjetadoDias;

  const restantesLinha: PrazoLinha =
    restantes === null
      ? { rotulo: 'Dias restantes', valor: 'Sem prazo definido', tone: 'neutral' }
      : restantes < 0
        ? { rotulo: 'Dias restantes', valor: `Passou há ${dias(Math.abs(restantes))}`, tone: 'danger' }
        : { rotulo: 'Dias restantes', valor: restantes === 0 ? 'Vence hoje' : dias(restantes), tone: 'success' };

  const atrasoLinha: PrazoLinha = {
    rotulo: 'Atraso',
    valor: prazo.atrasoDias > 0 ? dias(prazo.atrasoDias) : 'Sem atraso',
    tone: prazo.atrasoDias > 0 ? 'danger' : 'success',
  };

  const desvioLinha: PrazoLinha =
    desvio === null
      ? { rotulo: 'Desvio projetado', valor: NAO_DISPONIVEL, tone: 'neutral' }
      : desvio > 0
        ? { rotulo: 'Desvio projetado', valor: `Termina ${dias(desvio)} depois da previsão`, tone: 'danger' }
        : desvio < 0
          ? {
              rotulo: 'Desvio projetado',
              valor: `Termina ${dias(Math.abs(desvio))} antes da previsão`,
              tone: 'success',
            }
          : { rotulo: 'Desvio projetado', valor: 'Termina na data prevista', tone: 'success' };

  return [restantesLinha, atrasoLinha, desvioLinha];
}

/** Série da API + rótulo do eixo X. A API já completa os meses vazios com 0. */
export function serieParaGrafico(serie: SerieMensalAdmin[]): SerieMensalAdminGrafico[] {
  return serie.map((mes) => ({ ...mes, rotulo: formatMonthYearShort(mes.competencia) }));
}

/** Texto do `aria-label` do gráfico (leitor de tela): período e totais finais. */
export function resumoDoGrafico(serie: SerieMensalAdminGrafico[]): string {
  const primeiro = serie[0];
  const ultimo = serie[serie.length - 1];
  if (!primeiro || !ultimo) return 'Sem lançamentos nem medições.';
  const periodo =
    primeiro.competencia === ultimo.competencia ? primeiro.rotulo : `${primeiro.rotulo} a ${ultimo.rotulo}`;
  return `Gráfico de custo real e valor medido por mês, de ${periodo}. Até ${ultimo.rotulo}: custo real ${formatCurrency(ultimo.custoRealAcumulado)}, valor medido ${formatCurrency(ultimo.valorMedidoAcumulado)}.`;
}
