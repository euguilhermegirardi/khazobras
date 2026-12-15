import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { Prestador } from '@/interfaces/prestadores';
import { PrestadorForm } from './PrestadorForm';

interface PrestadorDialogProps {
  obraId: string;
  /** Prestador em edição; `null` = novo. */
  prestador: Prestador | null;
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

/** Diálogo de prestador. Existe só enquanto aberto (o formulário é descartado ao fechar). */
export const PrestadorDialog = ({ obraId, prestador, onClose, onSaved }: PrestadorDialogProps) => {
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
          <DialogTitle>{prestador ? 'Editar prestador' : 'Adicionar prestador'}</DialogTitle>
          <DialogDescription>
            Só o nome é obrigatório. Função e valor do contrato podem ficar em branco.
          </DialogDescription>
        </DialogHeader>
        <PrestadorForm obraId={obraId} prestador={prestador} onCancel={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
};
