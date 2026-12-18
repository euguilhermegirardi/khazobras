import { PageSection } from '@/components/PageSection';
import { ComparativoCard } from '../components/ComparativoCard';

const TITULO = 'Comparativo entre obras';
const DESCRICAO = 'Valores, custo real, margem, SPI, CPI e avanço de todas as obras lado a lado.';

/** Comparativo entre obras (SPEC §6 item 2), Admin e Master. O backend exige AdminOrMaster; Client recebe 403. */
export const ComparativoPage = () => (
  <PageSection title={TITULO} description={DESCRICAO}>
    <ComparativoCard />
  </PageSection>
);
