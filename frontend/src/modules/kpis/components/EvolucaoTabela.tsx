import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { KpisMesGrafico } from '@/interfaces/kpis';
import { cn } from '@/utils/cn';
import { formatDateOnly, formatMonthYearTitle } from '@/utils/dates';
import { formatCurrency } from '@/utils/format';
import { formatIndiceOuNd, formatPercentualOuNd, NAO_DISPONIVEL } from '../indicadores';

interface EvolucaoTabelaProps {
  serie: KpisMesGrafico[];
}

const NUM = 'text-right tabular-nums';
const CABECALHO = 'text-right';

/** Aba "Tabela": mesmos números do gráfico. Nulos viram "n/d" (nunca zero). Valores à direita. */
export const EvolucaoTabela = ({ serie }: EvolucaoTabelaProps) => (
  <Table className="table-fixed">
    <colgroup>
      <col />
      <col className="w-[100px]" />
      <col className="w-[90px]" />
      <col className="w-[70px]" />
      <col className="w-[140px]" />
      <col className="w-[150px]" />
      <col className="w-[70px]" />
    </colgroup>
    <TableCaption className="sr-only">SPI, CPI, avanço e custo por mês (passado estimado)</TableCaption>
    <TableHeader>
      <TableRow>
        <TableHead scope="col">Mês</TableHead>
        <TableHead scope="col" className={CABECALHO}>
          Planejado
        </TableHead>
        <TableHead scope="col" className={CABECALHO}>
          Real
        </TableHead>
        <TableHead scope="col" className={CABECALHO}>
          SPI
        </TableHead>
        <TableHead scope="col" className={CABECALHO}>
          Valor agregado
        </TableHead>
        <TableHead scope="col" className={CABECALHO}>
          Custo acumulado
        </TableHead>
        <TableHead scope="col" className={CABECALHO}>
          CPI
        </TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {serie.map((ponto, i) => {
        const rotulo = ponto.ehHoje ? `Hoje (${formatDateOnly(ponto.mes)})` : formatMonthYearTitle(ponto.mes);
        return (
          <TableRow key={`${ponto.mes}-${i}`}>
            <TableCell className={cn('truncate', ponto.ehHoje && 'font-medium')} title={rotulo}>
              {rotulo}
            </TableCell>
            <TableCell className={NUM}>{formatPercentualOuNd(ponto.avancoPlanejado)}</TableCell>
            <TableCell className={NUM}>{formatPercentualOuNd(ponto.avancoReal)}</TableCell>
            <TableCell className={NUM}>{formatIndiceOuNd(ponto.spi)}</TableCell>
            <TableCell className={NUM}>
              {ponto.valorAgregado === null ? NAO_DISPONIVEL : formatCurrency(ponto.valorAgregado)}
            </TableCell>
            <TableCell className={NUM}>{formatCurrency(ponto.custoRealAcumulado)}</TableCell>
            <TableCell className={NUM}>{formatIndiceOuNd(ponto.cpi)}</TableCell>
          </TableRow>
        );
      })}
    </TableBody>
  </Table>
);
