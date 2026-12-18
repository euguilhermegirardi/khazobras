import { CalendarClock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { DashboardAdminPrazo } from '@/interfaces/dashboardAdmin';
import { cn } from '@/utils/cn';
import { formatDateOnly } from '@/utils/dates';
import { linhasDoPrazo } from '../indicadores';

interface PrazoCardProps {
  prazo: DashboardAdminPrazo;
}

const TONE_CLASS = {
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-muted-foreground',
} as const;

const dataOuTraco = (data: string | null) => (data ? formatDateOnly(data) : '—');

export const PrazoCard = ({ prazo }: PrazoCardProps) => {
  // Constants derivadas
  const linhas = linhasDoPrazo(prazo);

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <CalendarClock aria-hidden />
          Prazo
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col text-[13px]">
          <div className="flex justify-between gap-3 border-b py-2">
            <dt className="text-muted-foreground">Início</dt>
            <dd>{dataOuTraco(prazo.dataInicio)}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b py-2">
            <dt className="text-muted-foreground">Previsão de término</dt>
            <dd>{dataOuTraco(prazo.dataPrevisaoTermino)}</dd>
          </div>
          {linhas.map((linha) => (
            <div key={linha.rotulo} className="flex justify-between gap-3 border-b py-2 last:border-b-0">
              <dt className="text-muted-foreground">{linha.rotulo}</dt>
              <dd className={cn('text-right font-medium', TONE_CLASS[linha.tone])}>{linha.valor}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
};
