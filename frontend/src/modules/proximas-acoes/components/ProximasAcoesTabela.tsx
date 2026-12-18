import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ProximaAcao, ProximaAcaoStatusRequest } from '@/interfaces/proximasAcoes';
import { formatDateOnly } from '@/utils/dates';
import { STATUS_OPCOES, statusBadge, statusParaRequest } from '../constants';

interface ProximasAcoesTabelaProps {
  acoes: ProximaAcao[];
  /** Trava os seletores de status enquanto uma troca está em andamento. */
  trocando: boolean;
  onTrocarStatus: (acao: ProximaAcao, status: ProximaAcaoStatusRequest) => void;
  onEditar: (acao: ProximaAcao) => void;
  onRemover: (acao: ProximaAcao) => void;
}

/** Ações da obra na ordem da API. A coluna "Alterar status" é o seletor que troca o status direto na linha. */
export const ProximasAcoesTabela = ({
  acoes,
  trocando,
  onTrocarStatus,
  onEditar,
  onRemover,
}: ProximasAcoesTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Responsável, prazo ("Sem prazo"), badge ("Em andamento"), seletor de status e Ações (Editar + Excluir) fixos;
        a descrição usa o resto e trunca com title. */}
    <colgroup>
      <col />
      <col className="w-40" />
      <col className="w-28" />
      <col className="w-32" />
      <col className="w-40" />
      <col className="w-40" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Ação</TableHead>
        <TableHead>Responsável</TableHead>
        <TableHead>Prazo</TableHead>
        <TableHead>Status</TableHead>
        <TableHead>Alterar status</TableHead>
        <TableHead className="text-right">Ações</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {acoes.map((acao) => {
        const badge = statusBadge(acao);
        return (
          <TableRow key={acao.id} className="h-[57px]">
            <TableCell className="truncate font-medium" title={acao.descricao}>
              {acao.descricao}
            </TableCell>
            <TableCell className="truncate text-muted-foreground" title={acao.responsavel ?? undefined}>
              {acao.responsavel ?? '—'}
            </TableCell>
            <TableCell className="tabular-nums">{acao.prazo ? formatDateOnly(acao.prazo) : 'Sem prazo'}</TableCell>
            <TableCell>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </TableCell>
            <TableCell>
              <NativeSelect
                aria-label={`Status de ${acao.descricao}`}
                value={statusParaRequest(acao.status)}
                disabled={trocando}
                onChange={(e) => onTrocarStatus(acao, e.target.value as ProximaAcaoStatusRequest)}
              >
                {STATUS_OPCOES.map((opcao) => (
                  <option key={opcao.value} value={opcao.value}>
                    {opcao.label}
                  </option>
                ))}
              </NativeSelect>
            </TableCell>
            <TableCell>
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Editar ${acao.descricao}`}
                  onClick={() => onEditar(acao)}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Excluir ${acao.descricao}`}
                  onClick={() => onRemover(acao)}
                >
                  Excluir
                </Button>
              </div>
            </TableCell>
          </TableRow>
        );
      })}
    </TableBody>
  </Table>
);
