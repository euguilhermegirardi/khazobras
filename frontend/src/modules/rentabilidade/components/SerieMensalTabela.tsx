import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { RentabilidadeSerieMesGrafico } from '@/interfaces/rentabilidade';
import { cn } from '@/utils/cn';
import { formatMonthYearTitle } from '@/utils/dates';
import { formatCurrency } from '@/utils/format';

interface SerieMensalTabelaProps {
  serie: RentabilidadeSerieMesGrafico[];
}

const NUM = 'text-right tabular-nums';
const margemClasse = (valor: number): string => cn(NUM, valor < 0 && 'text-danger');

/** Aba "Tabela": mesmos números do gráfico, mês a mês e acumulados. Valores à direita; margem negativa em vermelho. */
export const SerieMensalTabela = ({ serie }: SerieMensalTabelaProps) => (
  <Table className="table-fixed">
    <colgroup>
      <col className="w-[140px]" />
      <col />
      <col />
      <col />
      <col />
      <col />
      <col />
    </colgroup>
    <TableCaption className="sr-only">Receita medida, custo real e margem por mês</TableCaption>
    <TableHeader>
      <TableRow>
        <TableHead scope="col">Mês</TableHead>
        <TableHead scope="col" className="text-right">
          Receita medida
        </TableHead>
        <TableHead scope="col" className="text-right">
          Custo real
        </TableHead>
        <TableHead scope="col" className="text-right">
          Margem
        </TableHead>
        <TableHead scope="col" className="text-right">
          Receita acumulada
        </TableHead>
        <TableHead scope="col" className="text-right">
          Custo acumulado
        </TableHead>
        <TableHead scope="col" className="text-right">
          Margem acumulada
        </TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {serie.map((mes) => (
        <TableRow key={mes.mes}>
          <TableCell>{formatMonthYearTitle(mes.mes)}</TableCell>
          <TableCell className={NUM}>{formatCurrency(mes.receitaMedida)}</TableCell>
          <TableCell className={NUM}>{formatCurrency(mes.custoReal)}</TableCell>
          <TableCell className={margemClasse(mes.margem)}>{formatCurrency(mes.margem)}</TableCell>
          <TableCell className={NUM}>{formatCurrency(mes.receitaMedidaAcumulada)}</TableCell>
          <TableCell className={NUM}>{formatCurrency(mes.custoRealAcumulado)}</TableCell>
          <TableCell className={margemClasse(mes.margemAcumulada)}>{formatCurrency(mes.margemAcumulada)}</TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
);
