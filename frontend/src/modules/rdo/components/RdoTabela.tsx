import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { RdoResumo } from '@/interfaces/rdo';
import { formatDateOnly, formatWeekdayShort } from '@/utils/dates';
import { RdoClima } from './RdoClima';
import { RdoCondicaoBadge } from './RdoCondicaoBadge';

interface RdoTabelaProps {
  rdos: RdoResumo[];
  onVer: (rdo: RdoResumo) => void;
  onEditar: (rdo: RdoResumo) => void;
  onRemover: (rdo: RdoResumo) => void;
}

/** RDOs da obra (data mais nova primeiro): data, clima, condição, pessoas, resumo dos serviços, ocorrências e ações. */
export const RdoTabela = ({ rdos, onVer, onEditar, onRemover }: RdoTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Tudo fixo menos os serviços, que usam o resto e truncam com title. Clima (176 px) cabe "Tarde: Chuva forte"
        com ícone, sem truncar; fixas somam 864 px, sobrando ~118 px para os serviços em 1280. */}
    <colgroup>
      <col className="w-32" />
      <col className="w-44" />
      <col className="w-28" />
      <col className="w-20" />
      <col />
      <col className="w-36" />
      <col className="w-56" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Data</TableHead>
        <TableHead>Clima</TableHead>
        <TableHead>Condição</TableHead>
        <TableHead className="text-right">Pessoas</TableHead>
        <TableHead>Serviços executados</TableHead>
        <TableHead>Ocorrências</TableHead>
        <TableHead className="text-right">Ações</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {rdos.map((rdo) => {
        const data = formatDateOnly(rdo.data);
        return (
          <TableRow key={rdo.id}>
            <TableCell className="font-medium whitespace-nowrap">
              {data} <span className="font-normal text-muted-foreground">{formatWeekdayShort(rdo.data)}</span>
            </TableCell>
            <TableCell>
              <div className="flex flex-col gap-0.5">
                <span className="whitespace-nowrap">
                  <span className="text-muted-foreground">Manhã:</span> <RdoClima clima={rdo.climaManha} />
                </span>
                <span className="whitespace-nowrap">
                  <span className="text-muted-foreground">Tarde:</span> <RdoClima clima={rdo.climaTarde} />
                </span>
              </div>
            </TableCell>
            <TableCell>
              <RdoCondicaoBadge condicao={rdo.condicaoTrabalho} />
            </TableCell>
            <TableCell className="text-right tabular-nums">{rdo.totalPessoas}</TableCell>
            <TableCell className="truncate text-muted-foreground" title={rdo.servicosExecutados}>
              {rdo.servicosExecutados}
            </TableCell>
            <TableCell>{rdo.temOcorrencias ? <Badge variant="warning">Com ocorrências</Badge> : '—'}</TableCell>
            <TableCell>
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Ver RDO de ${data}`}
                  onClick={() => onVer(rdo)}
                >
                  Ver
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Editar RDO de ${data}`}
                  onClick={() => onEditar(rdo)}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Remover RDO de ${data}`}
                  onClick={() => onRemover(rdo)}
                >
                  Remover
                </Button>
              </div>
            </TableCell>
          </TableRow>
        );
      })}
    </TableBody>
  </Table>
);
