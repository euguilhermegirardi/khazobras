import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ComparativoObra } from '@/interfaces/dashboardAdmin';
import { formatCurrency, formatPercent } from '@/utils/format';
import { STATUS_BADGE, STATUS_LABEL } from '../constants';
import { formatIndice, formatPercentualOuNd, indiceTone, margemTone } from '../indicadores';

interface ComparativoTabelaProps {
  obras: ComparativoObra[];
}

const TONE_CLASS = {
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-muted-foreground',
} as const;

/** Uma linha por obra. Valores em R$ alinhados à direita; "n/d" quando o backend devolve `null`. */
export const ComparativoTabela = ({ obras }: ComparativoTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Valores até R$ 99.999.999,99 (~110px), margem "-100,0%", SPI/CPI "0,00", avanço "100% / 100%" e o link fixos. */}
    <colgroup>
      <col />
      <col className="w-28" />
      <col className="w-32" />
      <col className="w-32" />
      <col className="w-32" />
      <col className="w-[4.5rem]" />
      <col className="w-14" />
      <col className="w-14" />
      <col className="w-28" />
      <col className="w-20" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Obra</TableHead>
        <TableHead>Status</TableHead>
        <TableHead className="text-right">Contratado</TableHead>
        <TableHead className="text-right">Medido</TableHead>
        <TableHead className="text-right">Custo real</TableHead>
        <TableHead className="text-right">Margem</TableHead>
        <TableHead className="text-right">SPI</TableHead>
        <TableHead className="text-right">CPI</TableHead>
        <TableHead className="text-right">Avanço real / plan.</TableHead>
        <TableHead className="text-right">Dashboard</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {obras.map((obra) => (
        <TableRow key={obra.obraId}>
          <TableCell className="truncate font-medium" title={obra.nome}>
            {obra.nome}
          </TableCell>
          <TableCell>
            <Badge variant={STATUS_BADGE[obra.status]}>{STATUS_LABEL[obra.status]}</Badge>
          </TableCell>
          <TableCell className="text-right tabular-nums">{formatCurrency(obra.valorContratado)}</TableCell>
          <TableCell className="text-right tabular-nums">{formatCurrency(obra.valorMedido)}</TableCell>
          <TableCell className="text-right tabular-nums">{formatCurrency(obra.custoReal)}</TableCell>
          {/* O item do comparativo não traz `margemReais`: o sinal do percentual decide o tom (mesma regra do KPI). */}
          <TableCell
            className={`text-right tabular-nums ${TONE_CLASS[margemTone(obra.margemPercentual ?? 0, obra.margemPercentual)]}`}
          >
            {formatPercentualOuNd(obra.margemPercentual)}
          </TableCell>
          <TableCell className={`text-right tabular-nums ${TONE_CLASS[indiceTone(obra.spi)]}`}>
            {formatIndice(obra.spi)}
          </TableCell>
          <TableCell className={`text-right tabular-nums ${TONE_CLASS[indiceTone(obra.cpi)]}`}>
            {formatIndice(obra.cpi)}
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {formatPercent(obra.avancoReal)} / {formatPercent(obra.avancoPlanejado)}
          </TableCell>
          <TableCell>
            <div className="flex justify-end">
              <Button asChild size="sm" variant="outline">
                <Link
                  to={`/admin/obras/${encodeURIComponent(obra.obraId)}`}
                  aria-label={`Abrir dashboard de ${obra.nome}`}
                >
                  Abrir
                </Link>
              </Button>
            </div>
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
);
