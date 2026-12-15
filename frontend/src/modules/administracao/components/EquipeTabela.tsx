import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { EquipeMembro } from '@/interfaces/administracao';
import { formatCurrency } from '@/utils/format';
import { EQUIPE_STATUS_BADGE, EQUIPE_STATUS_LABEL } from '../constants';

interface EquipeTabelaProps {
  equipe: EquipeMembro[];
  onEditar: (membro: EquipeMembro) => void;
  onRemover: (membro: EquipeMembro) => void;
}

/** Equipe fixa (protótipo: admin.png, tabela "Equipe / colaboradores fixos"). */
export const EquipeTabela = ({ equipe, onEditar, onRemover }: EquipeTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Valor diária ("R$ 9.999.999.999,99" no limite), Status ("Inativo") e Ações (Editar + Remover) fixos;
        nome, função e contato dividem o resto e truncam com title. */}
    <colgroup>
      <col />
      <col className="w-44" />
      <col className="w-44" />
      <col className="w-40" />
      <col className="w-24" />
      <col className="w-40" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Nome</TableHead>
        <TableHead>Função</TableHead>
        <TableHead>Contato</TableHead>
        <TableHead className="text-right">Valor diária (R$)</TableHead>
        <TableHead>Status</TableHead>
        <TableHead className="text-right">Ações</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {equipe.map((membro) => (
        <TableRow key={membro.id}>
          <TableCell className="truncate font-medium" title={membro.nome}>
            {membro.nome}
          </TableCell>
          <TableCell className="truncate text-muted-foreground" title={membro.funcao ?? undefined}>
            {membro.funcao ?? '—'}
          </TableCell>
          <TableCell className="truncate text-muted-foreground" title={membro.contato ?? undefined}>
            {membro.contato ?? '—'}
          </TableCell>
          <TableCell className="truncate text-right tabular-nums">
            {membro.valorDiaria === null ? '—' : formatCurrency(membro.valorDiaria)}
          </TableCell>
          <TableCell>
            <Badge variant={EQUIPE_STATUS_BADGE[membro.status]}>{EQUIPE_STATUS_LABEL[membro.status]}</Badge>
          </TableCell>
          <TableCell>
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Editar ${membro.nome}`}
                onClick={() => onEditar(membro)}
              >
                Editar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Remover ${membro.nome}`}
                onClick={() => onRemover(membro)}
              >
                Remover
              </Button>
            </div>
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
);
