import { KpiCard } from '@/components/KpiCard';
import type { RentabilidadeResponse } from '@/interfaces/rentabilidade';
import { formatCurrency } from '@/utils/format';
import { formatCurrencyOuNd, formatPercentualOuNd, margemTone } from '../indicadores';

interface RentabilidadeKpisProps {
  rentabilidade: RentabilidadeResponse;
}

/** Duas fileiras: resultado (receita medida, custo real, margem, saldo a medir) e caixa (contratado, faturado, recebido). */
export const RentabilidadeKpis = ({ rentabilidade }: RentabilidadeKpisProps) => {
  // Constants derivadas
  const { receita, custo, margem } = rentabilidade;
  const saldoNegativo = receita.saldoAMedir < 0;

  // Return
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Receita medida"
          value={formatCurrency(receita.valorMedido)}
          hint="Medições aprovadas"
          tone="info"
        />
        <KpiCard
          label="Custo real"
          value={formatCurrency(custo.custoReal)}
          hint="Todos os lançamentos"
          tone="warning"
        />
        <KpiCard
          label="Margem"
          value={formatCurrency(margem.margemReais)}
          hint={`${formatPercentualOuNd(margem.margemPercentual)} da receita medida`}
          tone={margemTone(margem.margemReais)}
        />
        <KpiCard
          label={saldoNegativo ? 'Medido acima do contratado' : 'Saldo a medir'}
          value={formatCurrency(Math.abs(receita.saldoAMedir))}
          hint={`de ${formatCurrency(receita.valorContratado)}`}
          tone={saldoNegativo ? 'danger' : 'warning'}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Valor contratado" value={formatCurrency(receita.valorContratado)} tone="info" />
        <KpiCard
          label="Faturado"
          value={formatCurrency(receita.valorFaturado)}
          hint="Notas fiscais emitidas"
          tone="info"
        />
        <KpiCard
          label="Recebido"
          value={formatCurrencyOuNd(receita.valorRecebido)}
          hint={receita.valorRecebido === null ? 'Sem pagamentos registrados' : 'Pagamentos dos contratos'}
          tone={receita.valorRecebido === null ? 'neutral' : 'success'}
        />
        <KpiCard
          label="Margem de caixa"
          value={formatCurrencyOuNd(margem.margemDeCaixaReais)}
          hint="Recebido − custo real"
          tone={margemTone(margem.margemDeCaixaReais)}
        />
      </div>
    </div>
  );
};
