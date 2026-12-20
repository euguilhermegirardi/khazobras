import { Activity } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { KpisMes } from '@/interfaces/kpis';
import { NOTA_ESTIMADO } from '../constants';
import { serieParaGrafico } from '../indicadores';
import { EvolucaoGrafico } from './EvolucaoGrafico';
import { EvolucaoLegenda } from './EvolucaoLegenda';
import { EvolucaoTabela } from './EvolucaoTabela';

interface EvolucaoCardProps {
  serie: KpisMes[];
  /** Data de hoje do backend (`yyyy-MM-dd`): marca o ponto exato da série. */
  hoje: string;
}

/** Evolução do SPI e do CPI: abas Gráfico e Tabela, com a nota de que o passado é estimado. */
export const EvolucaoCard = ({ serie, hoje }: EvolucaoCardProps) => {
  // Constants derivadas
  const pontos = serieParaGrafico(serie, hoje);

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Activity aria-hidden />
          Evolução do SPI e do CPI
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="grafico" className="gap-3">
          <TabsList aria-label="Visão do card">
            <TabsTrigger value="grafico">Gráfico</TabsTrigger>
            <TabsTrigger value="tabela">Tabela</TabsTrigger>
          </TabsList>
          <TabsContent value="grafico">
            <EvolucaoLegenda />
            <EvolucaoGrafico serie={pontos} />
          </TabsContent>
          <TabsContent value="tabela">
            <EvolucaoTabela serie={pontos} />
          </TabsContent>
        </Tabs>
        <p className="mt-3 text-[11px] text-muted-foreground">{NOTA_ESTIMADO}</p>
      </CardContent>
    </Card>
  );
};
