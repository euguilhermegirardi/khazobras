import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { Fornecedor } from '@/interfaces/fornecedores';
import { FornecedorForm } from './FornecedorForm';

interface FornecedorDialogProps {
  /** Fornecedor em edição; `null` = novo. */
  fornecedor: Fornecedor | null;
  categorias: string[];
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

/** Diálogo de fornecedor. Existe só enquanto aberto (o formulário é descartado ao fechar). */
export const FornecedorDialog = ({ fornecedor, categorias, onClose, onSaved }: FornecedorDialogProps) => {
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
          <DialogTitle>{fornecedor ? 'Editar fornecedor' : 'Adicionar fornecedor'}</DialogTitle>
          <DialogDescription>
            Só o nome é obrigatório. Para parar de usar um fornecedor sem perder o cadastro, mude a situação para
            Inativo.
          </DialogDescription>
        </DialogHeader>
        <FornecedorForm fornecedor={fornecedor} categorias={categorias} onCancel={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
};
