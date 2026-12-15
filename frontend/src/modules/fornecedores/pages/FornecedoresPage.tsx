import { PageSection } from '@/components/PageSection';
import { KpiCard } from '@/components/KpiCard';
import { FornecedoresCard } from '../components/FornecedoresCard';
import { useResumoFornecedores } from '../hooks';

const TITULO = 'Fornecedores';
const DESCRICAO = 'Cadastro dos fornecedores de material: contato, CNPJ/CPF e categoria.';

/**
 * Fornecedores (SPEC §6 item 15), Admin e Master. Só o cadastro: pedidos, NFs e Prestadores do protótipo
 * (`fornecedores.png`) não existem na 1.0.0 (sem modelo de dados no backend).
 */
export const FornecedoresPage = () => {
  // Hooks
  const { data } = useResumoFornecedores();

  // Return
  return (
    <PageSection title={TITULO} description={DESCRICAO}>
      <div className="mb-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Fornecedores ativos" value={data ? data.ativos : '—'} tone="info" />
      </div>
      <FornecedoresCard />
    </PageSection>
  );
};
