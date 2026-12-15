import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import { UsuarioNovoForm } from './UsuarioNovoForm';

interface UsuarioNovoDialogProps {
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

/** Diálogo de novo usuário. Existe só enquanto aberto (o formulário, com a senha, é descartado ao fechar). */
export const UsuarioNovoDialog = ({ onClose, onSaved }: UsuarioNovoDialogProps) => {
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
          <DialogTitle>Novo usuário</DialogTitle>
          <DialogDescription>
            Informe os dados de acesso. Para o perfil Cliente, vincule as obras depois de criar.
          </DialogDescription>
        </DialogHeader>
        <UsuarioNovoForm onCancel={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
};
