import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ErrorState';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { EstoqueItem } from '@/interfaces/estoque';
import { ApiError } from '@/services/apiClient';
import { formatDateOnly } from '@/utils/dates';
import { formatQuantity } from '@/utils/format';
import { HISTORICO_LIMITE, MOVIMENTACAO_TIPO_BADGE, MOVIMENTACAO_TIPO_LABEL } from '../constants';
import { useEstoqueMovimentacoes } from '../hooks';

interface HistoricoDialogProps {
  obraId: string;
  item: EstoqueItem;
  onClose: () => void;
}

const MENSAGEM_ERRO = 'Não foi possível carregar o histórico.';
const NAO_ENCONTRADO = 'Item não encontrado: ele pode ter sido removido. Feche e confira a lista.';

/** Histórico de movimentações do item (as 500 mais recentes, na ordem do backend). Somente leitura. */
export const HistoricoDialog = ({ obraId, item, onClose }: HistoricoDialogProps) => {
  // Hooks
  const handleCloseAutoFocus = useDevolverFoco();
  const { data, isPending, isError, error, refetch } = useEstoqueMovimentacoes(obraId, item.id);

  // Constants derivadas
  const naoEncontrado = error instanceof ApiError && error.kind === 'not_found';
  const noLimite = (data?.length ?? 0) >= HISTORICO_LIMITE;

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open) onClose();
  };
  const handleRetry = () => void refetch();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Histórico de {item.nome}</DialogTitle>
          <DialogDescription>
            As movimentações não podem ser editadas nem removidas: para corrigir, registre a movimentação oposta.
          </DialogDescription>
        </DialogHeader>

        {isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando histórico…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        )}

        {isError && naoEncontrado && (
          <Alert variant="danger" role="alert">
            <AlertDescription>{NAO_ENCONTRADO}</AlertDescription>
          </Alert>
        )}

        {isError && !naoEncontrado && (
          <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />
        )}

        {data && data.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhuma movimentação registrada</p>
            <p className="mt-1 text-[13px]">Registre uma entrada ou uma saída para ver o histórico aqui.</p>
          </div>
        )}

        {data && data.length > 0 && (
          <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
            {noLimite && (
              <Alert variant="info" role="status">
                <AlertDescription>Mostrando as {HISTORICO_LIMITE} mais recentes.</AlertDescription>
              </Alert>
            )}
            <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
              <colgroup>
                <col className="w-32" />
                <col className="w-28" />
                <col />
              </colgroup>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Data</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((movimentacao) => (
                  <TableRow key={movimentacao.id}>
                    <TableCell className="tabular-nums">{formatDateOnly(movimentacao.data)}</TableCell>
                    <TableCell>
                      <Badge variant={MOVIMENTACAO_TIPO_BADGE[movimentacao.tipo]}>
                        {MOVIMENTACAO_TIPO_LABEL[movimentacao.tipo]}
                      </Badge>
                    </TableCell>
                    <TableCell className="truncate text-right tabular-nums">
                      {movimentacao.tipo === 'Entrada' ? '+' : '−'}
                      {formatQuantity(movimentacao.quantidade)} {item.unidade}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
