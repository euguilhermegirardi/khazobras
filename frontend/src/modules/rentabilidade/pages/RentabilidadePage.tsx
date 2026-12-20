import { useParams } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { PageSection } from '@/components/PageSection';
import { Skeleton } from '@/components/ui/skeleton';
import { CustoCategoriaCard } from '../components/CustoCategoriaCard';
import { ProjecaoCard } from '../components/ProjecaoCard';
import { RentabilidadeAvisos } from '../components/RentabilidadeAvisos';
import { RentabilidadeKpis } from '../components/RentabilidadeKpis';
import { SerieMensalCard } from '../components/SerieMensalCard';
import { MENSAGEM_VAZIO } from '../constants';
import { useRentabilidade } from '../hooks';
import { semMovimento } from '../indicadores';

const TITULO = 'Rentabilidade';
const DESCRICAO = 'Margem real da obra: receita medida, custo real e projeção no término. Só para a equipe.';
const MENSAGEM_ERRO = 'Não foi possível carregar a rentabilidade.';

/**
 * Rentabilidade da obra (SPEC §6 item 10), Admin e Master. Mostra receita, custo real, margem e recebido: esta é a
 * única tela que os usa; o cliente não tem rota nem DTO equivalente (regra 7 do CLAUDE.md). Fórmulas provisórias.
 */
export const RentabilidadePage = () => {
  // Hooks
  const { obraId = '' } = useParams();
  const { data, isPending, isError, error, refetch } = useRentabilidade(obraId);

  // Functions
  const handleRetry = () => void refetch();

  // Retornos breves
  if (isPending) {
    return (
      <PageSection title={TITULO} description={DESCRICAO}>
        <div role="status" className="flex flex-col gap-3.5">
          <span className="sr-only">Carregando rentabilidade…</span>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <Skeleton key={i} className="h-[74px] rounded-md" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-xl" />
          <div className="grid gap-3.5 lg:grid-cols-2">
            <Skeleton className="h-48 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
          </div>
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

  // Return: obra sem movimento não é erro; KPIs mostram os zeros e os cards dão lugar a uma mensagem.
  return (
    <PageSection title={TITULO} description={DESCRICAO}>
      <div className="flex flex-col gap-3.5">
        <RentabilidadeAvisos
          formulasProvisorias={data.formulasProvisorias}
          rotuloFormulas={data.rotuloFormulas}
          avisos={data.avisos}
          truncado={data.truncado}
        />
        <RentabilidadeKpis rentabilidade={data} />
        {semMovimento(data) ? (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">{MENSAGEM_VAZIO}</p>
            <p className="mt-1 text-[13px]">
              Quando houver custo lançado ou medição aprovada, o gráfico, as categorias e a projeção aparecem aqui.
            </p>
          </div>
        ) : (
          <>
            <SerieMensalCard serie={data.serieMensal} />
            <div className="grid gap-3.5 lg:grid-cols-2">
              <CustoCategoriaCard categorias={data.custo.custoPorCategoria} />
              <ProjecaoCard projecao={data.projecao} />
            </div>
          </>
        )}
      </div>
    </PageSection>
  );
};
