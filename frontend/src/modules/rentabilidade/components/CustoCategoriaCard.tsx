import { PieChart } from 'lucide-react';
import { ProgressBar } from '@/components/ProgressBar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { RentabilidadeCustoCategoria } from '@/interfaces/rentabilidade';
import { formatCurrency } from '@/utils/format';
import { CATEGORIA_LABEL } from '../constants';
import { formatPercentualOuNd } from '../indicadores';

interface CustoCategoriaCardProps {
  categorias: RentabilidadeCustoCategoria[];
}

/** Cada categoria: barra do % do custo (ProgressBar) e, abaixo, valor e % da receita medida; `null` = "n/d". */
export const CustoCategoriaCard = ({ categorias }: CustoCategoriaCardProps) => (
  <Card>
    <CardHeader>
      <CardTitle>
        <PieChart aria-hidden />
        Custo por categoria
      </CardTitle>
    </CardHeader>
    <CardContent>
      <ul aria-label="Custo por categoria" className="flex flex-col gap-3.5">
        {categorias.map((c) => (
          <li key={c.categoria}>
            <ProgressBar label={CATEGORIA_LABEL[c.categoria]} value={c.percentualDoCusto ?? 0} tone="warning" />
            <p className="mt-1 flex justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="tabular-nums">{formatCurrency(c.valor)}</span>
              <span className="tabular-nums">{formatPercentualOuNd(c.percentualDaReceita)} da receita medida</span>
            </p>
          </li>
        ))}
      </ul>
    </CardContent>
  </Card>
);
