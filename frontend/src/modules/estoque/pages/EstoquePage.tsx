import { useParams } from 'react-router-dom';
import { KpiCard } from '@/components/KpiCard';
import { PageSection } from '@/components/PageSection';
import { EstoqueCard } from '../components/EstoqueCard';
import { useEstoqueItensDaObra } from '../hooks';

const TITULO = 'Estoque';
const DESCRICAO = 'Materiais desta obra: saldo atual, entradas e saídas.';

/**
 * Estoque (SPEC §6 item 16), por obra, Admin e Master. Itens e movimentações; o saldo só muda por movimentação
 * (sem estoque mínimo, custo unitário nem vínculo com fornecedor na 1.0.0).
 */
export const EstoquePage = () => {
  // Hooks
  const { obraId = '' } = useParams();
  const { data } = useEstoqueItensDaObra(obraId);

  // Constants derivadas
  const total = data ? String(data.length) : '—';

  // Return
  return (
    <PageSection title={TITULO} description={DESCRICAO}>
      <div className="mb-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Itens em estoque" value={total} tone="info" />
      </div>
      <EstoqueCard obraId={obraId} />
    </PageSection>
  );
};
