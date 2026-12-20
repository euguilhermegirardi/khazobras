import { KpiCard } from '@/components/KpiCard';
import type { KpisResponse } from '@/interfaces/kpis';
import { formatDateOnly } from '@/utils/dates';
import { formatCurrency } from '@/utils/format';
import { formatPercentualOuNd, formatPontos, NAO_DISPONIVEL } from '../indicadores';

interface KpisApoioProps {
  kpis: KpisResponse;
}

const dataOuNd = (data: string | null): string => (data === null ? NAO_DISPONIVEL : formatDateOnly(data));

/** Linha de apoio: avanço planejado × real, EV, AC, contratado, início/fim previstos e fim projetado. */
export const KpisApoio = ({ kpis }: KpisApoioProps) => {
  // Constants derivadas
  const { prazo, custo } = kpis;

  // Return
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <KpiCard
        label="Avanço planejado × real"
        value={`${formatPercentualOuNd(prazo.avancoPlanejado)} × ${formatPercentualOuNd(prazo.avancoReal)}`}
        hint={`${formatPontos(prazo.desvioPontos)} (real − planejado)`}
        tone="info"
      />
      <KpiCard
        label="Valor agregado (EV)"
        value={formatCurrency(custo.valorAgregado)}
        hint="Avanço real × contratado"
        tone="info"
      />
      <KpiCard
        label="Custo real (AC)"
        value={formatCurrency(custo.custoReal)}
        hint="Todos os lançamentos"
        tone="warning"
      />
      <KpiCard label="Valor contratado" value={formatCurrency(custo.valorContratado)} tone="info" />
      <KpiCard
        label="Início e fim previstos"
        value={`${dataOuNd(prazo.inicioPrevisto)} – ${dataOuNd(prazo.fimPrevisto)}`}
        tone="neutral"
      />
      <KpiCard label="Fim projetado" value={dataOuNd(prazo.fimProjetado)} hint="No ritmo atual" tone="neutral" />
    </div>
  );
};
