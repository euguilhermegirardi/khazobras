import { useParams } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { PageSection } from '@/components/PageSection';
import { Skeleton } from '@/components/ui/skeleton';
import { EvolucaoCard } from '../components/EvolucaoCard';
import { KpisApoio } from '../components/KpisApoio';
import { KpisAvisos } from '../components/KpisAvisos';
import { KpisIndicadores } from '../components/KpisIndicadores';
import { MENSAGEM_VAZIO } from '../constants';
import { useKpis } from '../hooks';
import { semSerie } from '../indicadores';

const TITULO = 'KPIs';
const DESCRICAO = 'Prazo (SPI) e custo (CPI) da obra. Só para a equipe.';
const MENSAGEM_ERRO = 'Não foi possível carregar os KPIs.';

/**
 * KPIs da obra (SPEC §6 item 19: SPI/CPI, prazo e custo), Admin e Master. Mostra custo real e valor agregado: esta é a
 * única tela que os usa; o cliente não tem rota nem DTO equivalente (regra 7 do CLAUDE.md). Fórmulas provisórias.
 */
export const KpisPage = () => {
  // Hooks
  const { obraId = '' } = useParams();
  const { data, isPending, isError, error, refetch } = useKpis(obraId);

  // Functions
  const handleRetry = () => void refetch();

  // Retornos breves
  if (isPending) {
    return (
      <PageSection title={TITULO} description={DESCRICAO}>
        <div role="status" className="flex flex-col gap-3.5">
          <span className="sr-only">Carregando KPIs…</span>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[74px] rounded-md" />
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-[74px] rounded-md" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-xl" />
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

  // Return: obra sem etapas não é erro; os KPIs ficam e o card dá lugar a uma mensagem.
  return (
    <PageSection title={TITULO} description={DESCRICAO}>
      <div className="flex flex-col gap-3.5">
        <KpisAvisos
          formulasProvisorias={data.formulasProvisorias}
          rotuloFormulas={data.rotuloFormulas}
          avisos={data.avisos}
          truncado={data.truncado}
        />
        <KpisIndicadores kpis={data} />
        <KpisApoio kpis={data} />
        {semSerie(data) ? (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">{MENSAGEM_VAZIO}</p>
            <p className="mt-1 text-[13px]">Quando a obra tiver etapas, a evolução do SPI e do CPI aparece aqui.</p>
          </div>
        ) : (
          <EvolucaoCard serie={data.serieMensal} hoje={data.hoje} />
        )}
      </div>
    </PageSection>
  );
};
