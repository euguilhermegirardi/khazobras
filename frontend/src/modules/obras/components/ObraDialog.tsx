import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { Obra } from '@/interfaces/obra';
import { ObraForm } from './ObraForm';

interface ObraDialogProps {
  /** Obra em edição; `null` = nova. */
  obra: Obra | null;
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

/** Diálogo de obra (admin). Existe só enquanto aberto (o formulário é descartado ao fechar). */
export const ObraDialog = ({ obra, onClose, onSaved }: ObraDialogProps) => {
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
          <DialogTitle>{obra ? 'Editar obra' : 'Nova obra'}</DialogTitle>
          <DialogDescription>
            {obra
              ? 'Altere os dados da obra. Nada do que já foi lançado nela é apagado.'
              : 'Só o nome e o valor contratado são obrigatórios. A obra nasce em andamento.'}
          </DialogDescription>
        </DialogHeader>
        <ObraForm obra={obra} onCancel={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
};
