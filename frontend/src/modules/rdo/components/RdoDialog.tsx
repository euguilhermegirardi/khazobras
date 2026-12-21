import { ErrorState } from '@/components/ErrorState';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { RdoResumo } from '@/interfaces/rdo';
import { formatDateOnly } from '@/utils/dates';
import { useRdoDetalhe } from '../hooks';
import { RdoForm } from './RdoForm';

interface RdoDialogProps {
  obraId: string;
  /** Linha em edição (o detalhe completo é buscado ao abrir); `null` = novo RDO. */
  rdo: RdoResumo | null;
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_ERRO = 'Não foi possível carregar o RDO.';

/** Diálogo de registrar/editar RDO. Existe só enquanto aberto; ao editar, o formulário só monta com o detalhe em mãos. */
export const RdoDialog = ({ obraId, rdo, onClose, onSaved }: RdoDialogProps) => {
  // Hooks
  const handleCloseAutoFocus = useDevolverFoco();
  const detalhe = useRdoDetalhe(obraId, rdo?.id ?? '', rdo !== null);

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open) onClose();
  };
  const handleRetry = () => void detalhe.refetch();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{rdo ? 'Editar RDO' : 'Novo RDO'}</DialogTitle>
          <DialogDescription>
            {rdo
              ? `Diário de ${formatDateOnly(rdo.data)}. Ao salvar, o registro inteiro é substituído pelo que está na tela.`
              : 'Um RDO por dia. Data, clima, condição de trabalho e serviços executados são obrigatórios.'}
          </DialogDescription>
        </DialogHeader>

        {!rdo && <RdoForm obraId={obraId} rdo={null} onCancel={onClose} onSaved={onSaved} />}

        {rdo && detalhe.isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando RDO…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-24" />
            <Skeleton className="h-16" />
          </div>
        )}

        {rdo && detalhe.isError && !detalhe.data && (
          <>
            <ErrorState error={detalhe.error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Fechar
              </Button>
            </DialogFooter>
          </>
        )}

        {rdo && detalhe.data && <RdoForm obraId={obraId} rdo={detalhe.data} onCancel={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  );
};
