import { PieChart } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { CustoCategoria } from '@/interfaces/dashboardAdmin';
import { formatCurrency } from '@/utils/format';
import { CATEGORIA_COR, CATEGORIA_LABEL } from '../constants';

interface CustoCategoriaCardProps {
  categorias: CustoCategoria[];
}

export const CustoCategoriaCard = ({ categorias }: CustoCategoriaCardProps) => {
  // Constants derivadas: a fatia só desenha a barra (exibição); o valor vem pronto do backend.
  const total = categorias.reduce((soma, c) => soma + c.valor, 0);

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <PieChart aria-hidden />
          Custo por categoria
        </CardTitle>
      </CardHeader>
      <CardContent>
        {total <= 0 ? (
          <div className="rounded-xl border border-dashed p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum custo lançado ainda</p>
            <p className="mt-1 text-[13px]">Os lançamentos do Financeiro aparecem aqui por categoria.</p>
          </div>
        ) : (
          <ul aria-label="Custo por categoria" className="flex flex-col gap-3">
            {categorias.map((c) => {
              const fatia = Math.round((c.valor / total) * 100);
              return (
                <li key={c.categoria}>
                  <div className="mb-1 flex justify-between gap-2 text-xs text-muted-foreground">
                    <span>{CATEGORIA_LABEL[c.categoria]}</span>
                    <span className="tabular-nums">
                      {formatCurrency(c.valor)} · {fatia}%
                    </span>
                  </div>
                  <div aria-hidden className="h-2 overflow-hidden rounded bg-muted">
                    <div
                      className="h-2 rounded"
                      style={{ width: `${fatia}%`, backgroundColor: CATEGORIA_COR[c.categoria] }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
