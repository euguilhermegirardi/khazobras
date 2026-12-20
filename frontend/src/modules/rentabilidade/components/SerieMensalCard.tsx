import { TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { RentabilidadeSerieMes } from '@/interfaces/rentabilidade';
import { serieParaGrafico } from '../indicadores';
import { SerieMensalGrafico } from './SerieMensalGrafico';
import { SerieMensalLegenda } from './SerieMensalLegenda';
import { SerieMensalTabela } from './SerieMensalTabela';

interface SerieMensalCardProps {
  serie: RentabilidadeSerieMes[];
}

type Aba = 'mensal' | 'acumulado' | 'tabela';

export const SerieMensalCard = ({ serie }: SerieMensalCardProps) => {
  // Estados
  const [aba, setAba] = useState<Aba>('mensal');

  // Constants derivadas
  const pontos = serieParaGrafico(serie);

  // Functions
  const handleAba = (valor: string) => setAba(valor === 'acumulado' || valor === 'tabela' ? valor : 'mensal');

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <TrendingUp aria-hidden />
          Receita vs. custo por mês
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={aba} onValueChange={handleAba} className="gap-3">
          <TabsList aria-label="Visão do card">
            <TabsTrigger value="mensal">Mensal</TabsTrigger>
            <TabsTrigger value="acumulado">Acumulado</TabsTrigger>
            <TabsTrigger value="tabela">Tabela</TabsTrigger>
          </TabsList>
          {aba === 'tabela' ? (
            <TabsContent value="tabela">
              <SerieMensalTabela serie={pontos} />
            </TabsContent>
          ) : (
            <div>
              <SerieMensalLegenda modo={aba} />
              <SerieMensalGrafico serie={pontos} modo={aba} />
            </div>
          )}
        </Tabs>
      </CardContent>
    </Card>
  );
};
