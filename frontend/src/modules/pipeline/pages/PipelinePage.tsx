import { KpiCard } from '@/components/KpiCard';
import { PageSection } from '@/components/PageSection';
import { formatCurrency } from '@/utils/format';
import { PipelineCard } from '../components/PipelineCard';
import { useResumoPipeline } from '../hooks';

const TITULO = 'Pipeline';
const DESCRICAO = 'Oportunidades de novos clientes: etapa do funil, valor estimado e probabilidade.';

/**
 * Pipeline (SPEC §6 item 18), Admin e Master. CRM simples: tabela com a etapa editável por linha, sem arrastar e
 * soltar. Os indicadores usam o funil inteiro (não mudam com a busca) e não ponderam o valor pela probabilidade.
 */
export const PipelinePage = () => {
  // Hooks
  const { data } = useResumoPipeline();

  // Return
  return (
    <PageSection title={TITULO} description={DESCRICAO}>
      <div className="mb-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard label="Oportunidades em aberto" value={data ? data.emAberto : '—'} tone="info" />
        <KpiCard
          label="Valor em aberto"
          value={data ? formatCurrency(data.valorEmAberto) : '—'}
          hint="Soma dos valores estimados, de lead a negociação"
          tone="info"
        />
        <KpiCard label="Ganhas" value={data ? data.ganhas : '—'} tone="success" />
      </div>
      <PipelineCard />
    </PageSection>
  );
};
