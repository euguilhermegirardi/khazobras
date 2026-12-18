import { KpiCard } from '@/components/KpiCard';
import type { DashboardAdminResponse } from '@/interfaces/dashboardAdmin';
import { formatCurrency, formatPercent } from '@/utils/format';
import { formatIndice, formatPercentualOuNd, indiceTone, margemTone } from '../indicadores';

interface DashboardAdminKpisProps {
  dashboard: DashboardAdminResponse;
}

/** Duas fileiras de KPIs: valores (contratado, medido, a medir, custo real) e indicadores (margem, SPI, CPI, avanço). */
export const DashboardAdminKpis = ({ dashboard }: DashboardAdminKpisProps) => {
  // Constants derivadas
  const { valores, indicadores } = dashboard;
  const aMedirNegativo = valores.valorAMedir < 0;

  // Return
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Valor contratado" value={formatCurrency(valores.valorContratado)} tone="info" />
        <KpiCard
          label="Valor medido"
          value={formatCurrency(valores.valorMedido)}
          hint="Medições aprovadas"
          tone="info"
        />
        <KpiCard
          label={aMedirNegativo ? 'Medido acima do contratado' : 'Valor a medir'}
          value={formatCurrency(Math.abs(valores.valorAMedir))}
          hint={`de ${formatCurrency(valores.valorContratado)}`}
          tone={aMedirNegativo ? 'danger' : 'warning'}
        />
        <KpiCard
          label="Custo real"
          value={formatCurrency(valores.custoReal)}
          hint="Todos os lançamentos"
          tone="warning"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Margem"
          value={formatCurrency(valores.margemReais)}
          hint={`${formatPercentualOuNd(valores.margemPercentual)} do valor medido`}
          tone={margemTone(valores.margemReais, valores.margemPercentual)}
        />
        <KpiCard
          label="SPI (prazo)"
          value={formatIndice(indicadores.spi)}
          hint="Avanço real ÷ planejado"
          tone={indiceTone(indicadores.spi)}
        />
        <KpiCard
          label="CPI (custo)"
          value={formatIndice(indicadores.cpi)}
          hint="Valor agregado ÷ custo real"
          tone={indiceTone(indicadores.cpi)}
        />
        <KpiCard
          label="Avanço real"
          value={formatPercent(indicadores.avancoReal)}
          hint={`Planejado: ${formatPercent(indicadores.avancoPlanejado)}`}
          tone="info"
        />
      </div>
    </div>
  );
};
