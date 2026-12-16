import { useParams } from 'react-router-dom';
import { KpiCard } from '@/components/KpiCard';
import { PageSection } from '@/components/PageSection';
import { formatCurrency } from '@/utils/format';
import { PrestadoresCard } from '../components/PrestadoresCard';
import { usePrestadoresDaObra } from '../hooks';
import { somarContratos } from '../prestadorForm';

const TITULO = 'Prestadores';
const DESCRICAO = 'Prestadores de serviço desta obra: função e valor combinado em contrato.';

/**
 * Prestadores (SPEC §6 item 17), por obra, Admin e Master. Só o cadastro: contato, status e pagamentos por prestador
 * não existem na 1.0.0 (sem modelo de dados no backend).
 */
export const PrestadoresPage = () => {
  // Hooks
  const { obraId = '' } = useParams();
  const { data } = usePrestadoresDaObra(obraId);

  // Constants derivadas
  const total = data ? formatCurrency(somarContratos(data).total) : '—';
  const quantidade = data ? `${data.length} ${data.length === 1 ? 'prestador' : 'prestadores'}` : undefined;

  // Return
  return (
    <PageSection title={TITULO} description={DESCRICAO}>
      <div className="mb-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total contratado" value={total} hint={quantidade} tone="info" />
      </div>
      <PrestadoresCard obraId={obraId} />
    </PageSection>
  );
};
