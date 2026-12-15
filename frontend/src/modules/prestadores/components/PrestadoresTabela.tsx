import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Prestador } from '@/interfaces/prestadores';
import { formatCurrency } from '@/utils/format';

interface PrestadoresTabelaProps {
  prestadores: Prestador[];
  onEditar: (prestador: Prestador) => void;
  onRemover: (prestador: Prestador) => void;
}

/** Prestadores da obra: nome, função, valor do contrato e ações. */
export const PrestadoresTabela = ({ prestadores, onEditar, onRemover }: PrestadoresTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Função, valor (até "R$ 999.999.999.999,99") e Ações (Editar + Remover) fixos; o nome usa o resto e trunca com title. */}
    <colgroup>
      <col />
      <col className="w-48" />
      <col className="w-52" />
      <col className="w-40" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Prestador</TableHead>
        <TableHead>Função</TableHead>
        <TableHead className="text-right">Valor do contrato</TableHead>
        <TableHead className="text-right">Ações</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {prestadores.map((prestador) => (
        <TableRow key={prestador.id}>
          <TableCell className="truncate font-medium" title={prestador.nome}>
            {prestador.nome}
          </TableCell>
          <TableCell className="truncate text-muted-foreground" title={prestador.funcao ?? undefined}>
            {prestador.funcao ?? '—'}
          </TableCell>
          <TableCell className="truncate text-right tabular-nums">
            {prestador.valorContrato === null ? '—' : formatCurrency(prestador.valorContrato)}
          </TableCell>
          <TableCell>
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Editar ${prestador.nome}`}
                onClick={() => onEditar(prestador)}
              >
                Editar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Remover ${prestador.nome}`}
                onClick={() => onRemover(prestador)}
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
