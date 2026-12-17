import { PageSection } from '@/components/PageSection';
import { HistoricoCard } from '../components/HistoricoCard';

const TITULO = 'Histórico';
const DESCRICAO = 'Registro das ações feitas no sistema: quem fez, o quê e quando. Somente leitura.';

/**
 * Histórico/Log (SPEC §6 item 22), somente Master. Listagem geral da auditoria com busca, ação, entidade e período;
 * nenhuma escrita.
 */
export const HistoricoPage = () => (
  <PageSection title={TITULO} description={DESCRICAO}>
    <HistoricoCard />
  </PageSection>
);
