import { ListChecks } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { EtapaAdmin } from '@/interfaces/dashboardAdmin';
import { formatDateOnly } from '@/utils/dates';
import { formatPercent } from '@/utils/format';
import { ETAPA_STATUS_BADGE, ETAPA_STATUS_LABEL } from '../constants';

interface EtapasTabelaProps {
  etapas: EtapaAdmin[];
}

const data = (valor: string | null) => (valor ? formatDateOnly(valor) : '—');

/** "01/02/2026 – 15/03/2026"; qualquer ponta ausente vira "—". */
const periodo = (inicio: string | null, fim: string | null) =>
  inicio === null && fim === null ? '—' : `${data(inicio)} – ${data(fim)}`;

export const EtapasTabela = ({ etapas }: EtapasTabelaProps) => (
  <Card>
    <CardHeader>
      <CardTitle>
        <ListChecks aria-hidden />
        Etapas
      </CardTitle>
    </CardHeader>
    <CardContent>
      {etapas.length === 0 ? (
        <div className="rounded-xl border border-dashed p-7 text-center text-muted-foreground">
          <p className="text-[13px] font-medium text-foreground">Nenhuma etapa cadastrada ainda</p>
          <p className="mt-1 text-[13px]">Cadastre as etapas no Gantt editável para acompanhar o avanço.</p>
        </div>
      ) : (
        <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
          {/* Peso, percentuais, os dois períodos ("dd/mm/aaaa – dd/mm/aaaa") e a situação fixos; o nome usa o resto. */}
          <colgroup>
            <col />
            <col className="w-16" />
            <col className="w-24" />
            <col className="w-24" />
            <col className="w-52" />
            <col className="w-52" />
            <col className="w-28" />
          </colgroup>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Etapa</TableHead>
              <TableHead className="text-right">Peso</TableHead>
              <TableHead className="text-right">% concluído</TableHead>
              <TableHead className="text-right">% planejado</TableHead>
              <TableHead>Previsto</TableHead>
              <TableHead>Realizado</TableHead>
              <TableHead>Situação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {etapas.map((etapa) => (
              <TableRow key={etapa.etapaId}>
                <TableCell className="truncate font-medium" title={etapa.nome}>
                  {etapa.nome}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(etapa.peso)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(etapa.percentualConcluido)}</TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">
                  {etapa.percentualPlanejado === null ? '—' : formatPercent(etapa.percentualPlanejado)}
                </TableCell>
                <TableCell className="text-muted-foreground tabular-nums">
                  {periodo(etapa.dataInicioPrevista, etapa.dataFimPrevista)}
                </TableCell>
                <TableCell className="text-muted-foreground tabular-nums">
                  {periodo(etapa.dataInicioReal, etapa.dataFimReal)}
                </TableCell>
                <TableCell>
                  {etapa.atrasada ? (
                    <Badge variant="danger">Atrasada</Badge>
                  ) : (
                    <Badge variant={ETAPA_STATUS_BADGE[etapa.status]}>{ETAPA_STATUS_LABEL[etapa.status]}</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </CardContent>
  </Card>
);
