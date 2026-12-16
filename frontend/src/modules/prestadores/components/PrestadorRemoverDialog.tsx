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
import type { Prestador } from '@/interfaces/prestadores';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { useRemoverPrestador } from '../hooks';

interface PrestadorRemoverDialogProps {
  obraId: string;
  prestador: Prestador;
  onClose: () => void;
  onDone: (mensagem: string) => void;
}

const NAO_ENCONTRADO = 'Prestador não encontrado: ele já pode ter sido removido. Feche e confira a lista.';

/** Confirmação de remoção (exclusão definitiva, sem "inativar"). Erros aparecem aqui, sem fechar o diálogo. */
export const PrestadorRemoverDialog = ({ obraId, prestador, onClose, onDone }: PrestadorRemoverDialogProps) => {
  // Estados
  const [erro, setErro] = useState<MensagemErro | null>(null);
  // Hooks
  const remover = useRemoverPrestador(obraId);
  const handleCloseAutoFocus = useDevolverFoco();

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open && !remover.isPending) onClose();
  };

  const handleConfirm = async () => {
    setErro(null);
    try {
      await remover.mutateAsync(prestador.id);
      onDone('Prestador removido.');
    } catch (error) {
      setErro(toMensagemErro(error, 'Não foi possível remover o prestador. Tente novamente.', NAO_ENCONTRADO));
    }
  };

  const handleConfirmClick = () => void handleConfirm();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Remover prestador</DialogTitle>
          <DialogDescription>
            Remover {prestador.nome} desta obra? A exclusão é definitiva e não pode ser desfeita.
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
