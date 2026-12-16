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
import type { EstoqueItem } from '@/interfaces/estoque';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { useRemoverEstoqueItem } from '../hooks';

interface EstoqueRemoverDialogProps {
  obraId: string;
  item: EstoqueItem;
  onClose: () => void;
  onDone: (mensagem: string) => void;
}

const NAO_ENCONTRADO = 'Item não encontrado: ele já pode ter sido removido. Feche e confira a lista.';

/** Confirmação de remoção (definitiva). Item com movimentações (409) não sai: a mensagem da API aparece aqui. */
export const EstoqueRemoverDialog = ({ obraId, item, onClose, onDone }: EstoqueRemoverDialogProps) => {
  // Estados
  const [erro, setErro] = useState<MensagemErro | null>(null);
  // Hooks
  const remover = useRemoverEstoqueItem(obraId);
  const handleCloseAutoFocus = useDevolverFoco();

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open && !remover.isPending) onClose();
  };

  const handleConfirm = async () => {
    setErro(null);
    try {
      await remover.mutateAsync(item.id);
      onDone('Item removido.');
    } catch (error) {
      setErro(toMensagemErro(error, 'Não foi possível remover o item. Tente novamente.', NAO_ENCONTRADO));
    }
  };

  const handleConfirmClick = () => void handleConfirm();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Remover item</DialogTitle>
          <DialogDescription>
            Remover {item.nome} desta obra? A exclusão é definitiva e não pode ser desfeita. Itens que já têm
            movimentações não podem ser removidos.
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
