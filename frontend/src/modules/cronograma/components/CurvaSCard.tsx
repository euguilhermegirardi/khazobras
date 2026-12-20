import { ChartLine } from 'lucide-react';
import { ErrorState } from '@/components/ErrorState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCurvaS } from '../hooks';
import { hojeNaSerie, resumoDaCurva } from '../curvaS';
import { CurvaSAvisos } from './CurvaSAvisos';
import { CurvaSGrafico } from './CurvaSGrafico';
import { CurvaSKpis } from './CurvaSKpis';
import { CurvaSLegenda } from './CurvaSLegenda';
import { CurvaSTabela } from './CurvaSTabela';

interface CurvaSCardProps {
  obraId: string;
}

const MENSAGEM_ERRO = 'Não foi possível carregar a Curva S.';

/** Card "Curva S" (só admin): busca a própria curva, então um erro aqui não derruba o resto da página. */
export const CurvaSCard = ({ obraId }: CurvaSCardProps) => {
  // Hooks
  const { data, isPending, isError, error, refetch } = useCurvaS(obraId);

  // Functions
  const handleRetry = () => void refetch();

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <ChartLine aria-hidden />
          Curva S
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <div role="status" className="flex flex-col gap-3">
            <span className="sr-only">Carregando Curva S…</span>
            <div className="grid gap-3 sm:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-[74px] rounded-md" />
              ))}
            </div>
            <Skeleton className="h-[280px] rounded-xl" />
          </div>
        ) : isError ? (
          <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />
        ) : (
          <div className="flex flex-col gap-3">
            <CurvaSAvisos
              formulasProvisorias={data.formulasProvisorias}
              rotuloFormulas={data.rotuloFormulas}
              etapasSemDatas={data.etapasSemDatas}
              avisos={data.avisos}
              truncado={data.truncado}
            />
            <CurvaSKpis
              avancoPlanejado={data.avancoPlanejado}
              avancoReal={data.avancoReal}
              desvioPontos={data.desvioPontos}
            />
            {data.pontos.length === 0 ? (
              <div className="rounded-xl border border-dashed p-7 text-center text-muted-foreground">
                <p className="text-[13px] font-medium text-foreground">Sem etapas com datas para montar a curva</p>
                <p className="mt-1 text-[13px]">Informe as datas previstas das etapas no Gantt editável.</p>
              </div>
            ) : (
              <Tabs defaultValue="grafico" className="gap-3">
                <TabsList aria-label="Visão da Curva S">
                  <TabsTrigger value="grafico">Gráfico</TabsTrigger>
                  <TabsTrigger value="tabela">Tabela</TabsTrigger>
                </TabsList>
                <TabsContent value="grafico">
                  <CurvaSLegenda comHoje={hojeNaSerie(data.pontos, data.hoje) !== null} />
                  <CurvaSGrafico
                    pontos={data.pontos}
                    hoje={hojeNaSerie(data.pontos, data.hoje)}
                    resumo={resumoDaCurva(data.pontos, data.avancoPlanejado, data.avancoReal)}
                  />
                </TabsContent>
                <TabsContent value="tabela">
                  <CurvaSTabela pontos={data.pontos} hoje={data.hoje} />
                </TabsContent>
              </Tabs>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
