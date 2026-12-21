import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { PageSection } from '@/components/PageSection';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { AvisosIndicadores } from '../components/AvisosIndicadores';
import { CustoCategoriaCard } from '../components/CustoCategoriaCard';
import { DashboardAdminKpis } from '../components/DashboardAdminKpis';
import { EtapasTabela } from '../components/EtapasTabela';
import { PrazoCard } from '../components/PrazoCard';
import { SerieMensalCard } from '../components/SerieMensalCard';
import { STATUS_BADGE, STATUS_LABEL } from '../constants';
import { useDashboardAdmin } from '../hooks';

const TITULO = 'Dashboard';
const DESCRICAO = 'Indicadores internos da obra: custo real, margem, prazo e avanço.';
const MENSAGEM_ERRO = 'Não foi possível carregar o dashboard.';

interface DashboardAdminPageProps {
  /**
   * Ações extras no cabeçalho, recebidas da rota (módulo não importa módulo): hoje, o botão do PDF consolidado.
   * Recebe o id da obra da rota.
   */
  renderAcoes?: (obraId: string) => ReactNode;
}

/**
 * Dashboard admin da obra (SPEC §6 item 2), Admin e Master. Mostra custo real, margem, SPI e CPI: esta é a única tela
 * que os usa; a visão cliente tem DTO e rota próprios (regra 7 do CLAUDE.md). As fórmulas ainda são provisórias.
 */
export const DashboardAdminPage = ({ renderAcoes }: DashboardAdminPageProps) => {
  // Hooks
  const { obraId = '' } = useParams();
  const { data, isPending, isError, error, refetch } = useDashboardAdmin(obraId);

  // Functions
  const handleRetry = () => void refetch();

  // Retornos breves
  if (isPending) {
    return (
      <PageSection title={TITULO} description={DESCRICAO}>
        <div role="status" className="flex flex-col gap-3.5">
          <span className="sr-only">Carregando dashboard…</span>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <Skeleton key={i} className="h-[74px] rounded-md" />
            ))}
          </div>
          <div className="grid gap-3.5 lg:grid-cols-5">
            <Skeleton className="h-80 rounded-xl lg:col-span-3" />
            <Skeleton className="h-80 rounded-xl lg:col-span-2" />
          </div>
          <Skeleton className="h-48 rounded-xl" />
        </div>
      </PageSection>
    );
  }

  if (isError) {
    return (
      <PageSection title={TITULO} description={DESCRICAO}>
        <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />
      </PageSection>
    );
  }

  // Return: obra sem etapas, lançamentos ou medições não é erro; cada card mostra o seu estado vazio.
  return (
    <PageSection
      title={data.obra.nome}
      description={data.obra.clienteNome ? `Cliente: ${data.obra.clienteNome} · ${DESCRICAO}` : DESCRICAO}
      actions={
        <>
          <Badge variant={STATUS_BADGE[data.obra.status]}>{STATUS_LABEL[data.obra.status]}</Badge>
          {renderAcoes?.(obraId)}
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <AvisosIndicadores
          formulasProvisorias={data.formulasProvisorias}
          rotuloFormulas={data.rotuloFormulas}
          etapasSemDatas={data.indicadores.etapasSemDatas}
          avisos={data.avisos}
        />
        <DashboardAdminKpis dashboard={data} />
        <div className="grid gap-3.5 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <SerieMensalCard serie={data.serieMensal} />
          </div>
          <div className="flex flex-col gap-3.5 lg:col-span-2">
            <PrazoCard prazo={data.prazo} />
            <CustoCategoriaCard categorias={data.custoPorCategoria} />
          </div>
        </div>
        <EtapasTabela etapas={data.etapas} />
      </div>
    </PageSection>
  );
};
