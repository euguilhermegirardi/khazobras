import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { EstoqueItem } from '@/interfaces/estoque';
import { MovimentacaoForm } from './MovimentacaoForm';

interface MovimentacaoDialogProps {
  obraId: string;
  item: EstoqueItem;
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

/** Diálogo "Registrar movimentação" de um item. Existe só enquanto aberto. */
export const MovimentacaoDialog = ({ obraId, item, onClose, onSaved }: MovimentacaoDialogProps) => {
  // Hooks
  const handleCloseAutoFocus = useDevolverFoco();

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open) onClose();
  };

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Registrar movimentação</DialogTitle>
          <DialogDescription>
            Entrada soma ao saldo e saída desconta dele. A movimentação não pode ser editada depois: para corrigir,
            registre a movimentação oposta.
          </DialogDescription>
        </DialogHeader>
        <MovimentacaoForm obraId={obraId} item={item} onCancel={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
};
