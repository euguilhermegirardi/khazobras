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
import type { Oportunidade } from '@/interfaces/pipeline';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { useRemoverOportunidade } from '../hooks';

interface OportunidadeRemoverDialogProps {
  oportunidade: Oportunidade;
  onClose: () => void;
  onDone: (mensagem: string) => void;
}

const NAO_ENCONTRADO = 'Oportunidade não encontrada: ela já pode ter sido removida. Feche e confira a lista.';

/** Confirmação de remoção (definitiva). */
export const OportunidadeRemoverDialog = ({ oportunidade, onClose, onDone }: OportunidadeRemoverDialogProps) => {
  // Estados
  const [erro, setErro] = useState<MensagemErro | null>(null);
  // Hooks
  const remover = useRemoverOportunidade();
  const handleCloseAutoFocus = useDevolverFoco();

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open && !remover.isPending) onClose();
  };

  const handleConfirm = async () => {
    setErro(null);
    try {
      await remover.mutateAsync(oportunidade.id);
      onDone('Oportunidade removida.');
    } catch (error) {
      setErro(toMensagemErro(error, 'Não foi possível remover a oportunidade. Tente novamente.', NAO_ENCONTRADO));
    }
  };

  const handleConfirmClick = () => void handleConfirm();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Remover oportunidade</DialogTitle>
          <DialogDescription>
            Remover {oportunidade.nomeClientePotencial} do pipeline? A exclusão é definitiva e não pode ser desfeita.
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
