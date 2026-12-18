import { useParams } from 'react-router-dom';
import { KpiCard } from '@/components/KpiCard';
import { PageSection } from '@/components/PageSection';
import { ProximasAcoesCard } from '../components/ProximasAcoesCard';
import { useResumoProximasAcoes } from '../hooks';

const TITULO = 'Próximas ações';
const DESCRICAO = 'O que precisa ser feito nesta obra: responsável, prazo e status de cada ação.';

/**
 * Próximas ações (SPEC §6 item 3), por obra, Admin e Master. Uso interno: não existe visão do cliente. O resumo usa a
 * lista inteira da obra (não muda com os filtros) e conta "atrasadas" pelo campo `atrasada` da API.
 */
export const ProximasAcoesPage = () => {
  // Hooks
  const { obraId = '' } = useParams();
  const { data } = useResumoProximasAcoes(obraId);

  // Return
  return (
    <PageSection title={TITULO} description={DESCRICAO}>
      <div className="mb-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total de ações" value={data ? data.total : '—'} tone="neutral" />
        <KpiCard label="Em aberto" value={data ? data.emAberto : '—'} hint="Pendentes e em andamento" tone="info" />
        <KpiCard label="Atrasadas" value={data ? data.atrasadas : '—'} hint="Prazo já passou" tone="danger" />
        <KpiCard label="Concluídas" value={data ? data.concluidas : '—'} tone="success" />
      </div>
      <ProximasAcoesCard obraId={obraId} />
    </PageSection>
  );
};
