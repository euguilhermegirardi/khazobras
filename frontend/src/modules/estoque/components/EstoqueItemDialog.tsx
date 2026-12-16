import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { EstoqueItem } from '@/interfaces/estoque';
import { EstoqueItemForm } from './EstoqueItemForm';

interface EstoqueItemDialogProps {
  obraId: string;
  /** Item em edição; `null` = novo. */
  item: EstoqueItem | null;
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

/** Diálogo do item de estoque. Existe só enquanto aberto (o formulário é descartado ao fechar). */
export const EstoqueItemDialog = ({ obraId, item, onClose, onSaved }: EstoqueItemDialogProps) => {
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
          <DialogTitle>{item ? 'Editar item' : 'Adicionar item'}</DialogTitle>
          <DialogDescription>
            {item
              ? 'Altere o nome ou a unidade. O saldo só muda ao registrar uma movimentação.'
              : 'Informe o nome e a unidade do material.'}
          </DialogDescription>
        </DialogHeader>
        <EstoqueItemForm obraId={obraId} item={item} onCancel={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
};
