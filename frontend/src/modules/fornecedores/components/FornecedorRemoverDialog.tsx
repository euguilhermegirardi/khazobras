import { useState } from 'react';
import { ErroAlert } from '@/components/ErroAlert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { Fornecedor } from '@/interfaces/fornecedores';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { useRemoverFornecedor } from '../hooks';

interface FornecedorRemoverDialogProps {
  fornecedor: Fornecedor;
  onClose: () => void;
  onDone: (mensagem: string) => void;
}

const NAO_ENCONTRADO = 'Fornecedor não encontrado: ele já pode ter sido removido. Feche e confira a lista.';

/** Confirmação de remoção (exclusão definitiva). Erros aparecem aqui, sem fechar o diálogo. */
export const FornecedorRemoverDialog = ({ fornecedor, onClose, onDone }: FornecedorRemoverDialogProps) => {
  // Estados
  const [erro, setErro] = useState<MensagemErro | null>(null);
  // Hooks
  const remover = useRemoverFornecedor();
  const handleCloseAutoFocus = useDevolverFoco();

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open && !remover.isPending) onClose();
  };

  const handleConfirm = async () => {
    setErro(null);
    try {
      await remover.mutateAsync(fornecedor.id);
      onDone('Fornecedor removido.');
    } catch (error) {
      setErro(toMensagemErro(error, 'Não foi possível remover o fornecedor. Tente novamente.', NAO_ENCONTRADO));
    }
  };

  const handleConfirmClick = () => void handleConfirm();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Remover fornecedor</DialogTitle>
          <DialogDescription>
            Remover {fornecedor.nome}? A exclusão é definitiva e não pode ser desfeita. Se só quer parar de usar este
            fornecedor, prefira editá-lo e mudar a situação para Inativo.
          </DialogDescription>
        </DialogHeader>
        {erro && <ErroAlert erro={erro} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={remover.isPending}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" onClick={handleConfirmClick} disabled={remover.isPending}>
            {remover.isPending ? 'Removendo…' : 'Remover'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
