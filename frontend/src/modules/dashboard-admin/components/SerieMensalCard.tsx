import { TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { SerieMensalAdmin } from '@/interfaces/dashboardAdmin';
import { serieParaGrafico } from '../indicadores';
import { SerieMensalGrafico } from './SerieMensalGrafico';
import { SerieMensalLegenda } from './SerieMensalLegenda';
import { SerieMensalTabela } from './SerieMensalTabela';

interface SerieMensalCardProps {
  serie: SerieMensalAdmin[];
}

type Modo = 'mensal' | 'acumulado';

export const SerieMensalCard = ({ serie }: SerieMensalCardProps) => {
  // Estados
  const [modo, setModo] = useState<Modo>('mensal');

  // Constants derivadas
  const pontos = serieParaGrafico(serie);

  // Functions
  const handleModo = (valor: string) => setModo(valor === 'acumulado' ? 'acumulado' : 'mensal');

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <TrendingUp aria-hidden />
          Custo real × valor medido por mês
        </CardTitle>
      </CardHeader>
      <CardContent>
        {pontos.length === 0 ? (
          <div className="rounded-xl border border-dashed p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Ainda não há lançamentos nem medições</p>
            <p className="mt-1 text-[13px]">
              Quando houver custo lançado ou medição aprovada, a série mensal aparece aqui.
            </p>
          </div>
        ) : (
          <Tabs value={modo} onValueChange={handleModo} className="gap-3">
            <TabsList aria-label="Visão do gráfico">
              <TabsTrigger value="mensal">Mensal</TabsTrigger>
              <TabsTrigger value="acumulado">Acumulado</TabsTrigger>
            </TabsList>
            <div>
              <SerieMensalLegenda modo={modo} />
              <SerieMensalGrafico serie={pontos} modo={modo} />
              <SerieMensalTabela serie={pontos} />
            </div>
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
};
