import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { EstoqueItem } from '@/interfaces/estoque';
import { formatQuantity } from '@/utils/format';

interface EstoqueTabelaProps {
  itens: EstoqueItem[];
  onMovimentar: (item: EstoqueItem) => void;
  onHistorico: (item: EstoqueItem) => void;
  onEditar: (item: EstoqueItem) => void;
  onRemover: (item: EstoqueItem) => void;
}

/** Itens da obra: nome, unidade, saldo atual e ações. */
export const EstoqueTabela = ({ itens, onMovimentar, onHistorico, onEditar, onRemover }: EstoqueTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Unidade (até 20 caracteres), saldo (até "9.999.999.999,99") e as 4 ações fixos; o nome usa o resto e trunca com title. */}
    <colgroup>
      <col />
      <col className="w-28" />
      <col className="w-40" />
      <col className="w-[26rem]" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Item</TableHead>
        <TableHead>Unidade</TableHead>
        <TableHead className="text-right">Quantidade atual</TableHead>
        <TableHead className="text-right">Ações</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {itens.map((item) => (
        <TableRow key={item.id}>
          <TableCell className="truncate font-medium" title={item.nome}>
            {item.nome}
          </TableCell>
          <TableCell className="truncate text-muted-foreground" title={item.unidade}>
            {item.unidade}
          </TableCell>
          <TableCell className="truncate text-right tabular-nums">{formatQuantity(item.quantidadeAtual)}</TableCell>
          <TableCell>
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                aria-label={`Registrar movimentação de ${item.nome}`}
                onClick={() => onMovimentar(item)}
              >
                Registrar movimentação
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Histórico de ${item.nome}`}
                onClick={() => onHistorico(item)}
              >
                Histórico
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Editar ${item.nome}`}
                onClick={() => onEditar(item)}
              >
                Editar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Remover ${item.nome}`}
                onClick={() => onRemover(item)}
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
