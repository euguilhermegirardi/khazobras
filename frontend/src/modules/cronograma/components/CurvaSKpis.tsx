import { KpiCard } from '@/components/KpiCard';
import { desvioTone, formatDesvio, formatPercentualCurva } from '../curvaS';

interface CurvaSKpisProps {
  avancoPlanejado: number | null;
  avancoReal: number | null;
  desvioPontos: number | null;
}

/** Três KPIs de hoje: planejado, real estimado e desvio em pontos percentuais. */
export const CurvaSKpis = ({ avancoPlanejado, avancoReal, desvioPontos }: CurvaSKpisProps) => (
  <div className="grid gap-3 sm:grid-cols-3">
    <KpiCard label="Planejado hoje" value={formatPercentualCurva(avancoPlanejado)} tone="info" />
    <KpiCard label="Real hoje (estimado)" value={formatPercentualCurva(avancoReal)} tone="warning" />
    <KpiCard
      label="Desvio"
      value={formatDesvio(desvioPontos)}
      hint="Real menos planejado"
      tone={desvioTone(desvioPontos)}
    />
  </div>
);
