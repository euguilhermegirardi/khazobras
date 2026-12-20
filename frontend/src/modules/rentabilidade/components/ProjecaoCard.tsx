import { Target } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { RentabilidadeProjecao } from '@/interfaces/rentabilidade';
import { cn } from '@/utils/cn';
import { formatPercent } from '@/utils/format';
import { formatCurrencyOuNd, formatPercentualOuNd, margemTone } from '../indicadores';

interface ProjecaoCardProps {
  projecao: RentabilidadeProjecao;
}

const TONE_CLASS = {
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-muted-foreground',
} as const;

/** Projeção no término (provisória): avanço real, custo estimado e margem projetada; `null` = "n/d", nunca 0. */
export const ProjecaoCard = ({ projecao }: ProjecaoCardProps) => {
  // Constants derivadas
  const tone = TONE_CLASS[margemTone(projecao.margemProjetadaReais)];
  const linhas = [
    { rotulo: 'Avanço real', valor: formatPercent(projecao.avancoReal), classe: '' },
    { rotulo: 'Custo estimado no término', valor: formatCurrencyOuNd(projecao.custoEstimadoNoTermino), classe: '' },
    { rotulo: 'Margem projetada', valor: formatCurrencyOuNd(projecao.margemProjetadaReais), classe: tone },
    { rotulo: 'Margem projetada (%)', valor: formatPercentualOuNd(projecao.margemProjetadaPercentual), classe: tone },
  ];

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Target aria-hidden />
          Projeção no término
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-2.5">
          {linhas.map((l) => (
            <div key={l.rotulo} className="flex items-baseline justify-between gap-2">
              <dt className="text-xs text-muted-foreground">{l.rotulo}</dt>
              <dd className={cn('text-[15px] font-semibold tabular-nums', l.classe)}>{l.valor}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[11px] text-muted-foreground">
          Projeção provisória: assume que o custo continua no mesmo ritmo do avanço da obra até o término.
        </p>
      </CardContent>
    </Card>
  );
};
