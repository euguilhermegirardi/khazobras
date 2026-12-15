import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { EquipeMembro } from '@/interfaces/administracao';
import { EquipeForm } from './EquipeForm';

interface EquipeDialogProps {
  /** Colaborador em edição; `null` = novo. */
  membro: EquipeMembro | null;
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

/** Diálogo de colaborador. Existe só enquanto aberto (o formulário é descartado ao fechar). */
export const EquipeDialog = ({ membro, onClose, onSaved }: EquipeDialogProps) => {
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
          <DialogTitle>{membro ? 'Editar colaborador' : 'Adicionar colaborador'}</DialogTitle>
          <DialogDescription>Só o nome é obrigatório. O valor da diária é de uso interno da empresa.</DialogDescription>
        </DialogHeader>
        <EquipeForm membro={membro} onCancel={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
};
