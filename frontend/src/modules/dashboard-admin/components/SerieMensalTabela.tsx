import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { SerieMensalAdminGrafico } from '@/interfaces/dashboardAdmin';
import { formatMonthYearTitle } from '@/utils/dates';
import { formatCurrency } from '@/utils/format';

interface SerieMensalTabelaProps {
  serie: SerieMensalAdminGrafico[];
}

/** Alternativa acessível ao gráfico (leitor de tela): escondida só visualmente (`sr-only`), mesmos números. */
export const SerieMensalTabela = ({ serie }: SerieMensalTabelaProps) => (
  <div className="sr-only">
    <Table>
      <TableCaption>Custo real e valor medido por mês</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Mês</TableHead>
          <TableHead scope="col">Custo real</TableHead>
          <TableHead scope="col">Valor medido</TableHead>
          <TableHead scope="col">Custo real acumulado</TableHead>
          <TableHead scope="col">Valor medido acumulado</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {serie.map((mes) => (
          <TableRow key={mes.competencia}>
            <TableCell>{formatMonthYearTitle(mes.competencia)}</TableCell>
            <TableCell>{formatCurrency(mes.custoReal)}</TableCell>
            <TableCell>{formatCurrency(mes.valorMedido)}</TableCell>
            <TableCell>{formatCurrency(mes.custoRealAcumulado)}</TableCell>
            <TableCell>{formatCurrency(mes.valorMedidoAcumulado)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);
