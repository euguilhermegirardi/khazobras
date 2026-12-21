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
import type { RdoResumo } from '@/interfaces/rdo';
import { formatDateOnly } from '@/utils/dates';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { useRemoverRdo } from '../hooks';

interface RemoverRdoDialogProps {
  obraId: string;
  rdo: RdoResumo;
  onClose: () => void;
  onDone: (mensagem: string) => void;
}

const NAO_ENCONTRADO = 'RDO não encontrado: ele já pode ter sido removido. Feche e confira a lista.';

/** Confirmação de remoção (exclusão definitiva). Erros aparecem aqui, sem fechar o diálogo. */
export const RemoverRdoDialog = ({ obraId, rdo, onClose, onDone }: RemoverRdoDialogProps) => {
  // Estados
  const [erro, setErro] = useState<MensagemErro | null>(null);
  // Hooks
  const remover = useRemoverRdo(obraId);
  const handleCloseAutoFocus = useDevolverFoco();

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open && !remover.isPending) onClose();
  };

  const handleConfirm = async () => {
    setErro(null);
    try {
      await remover.mutateAsync(rdo.id);
      onDone('RDO removido.');
    } catch (error) {
      setErro(toMensagemErro(error, 'Não foi possível remover o RDO. Tente novamente.', NAO_ENCONTRADO));
    }
  };

  const handleConfirmClick = () => void handleConfirm();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Remover RDO</DialogTitle>
          <DialogDescription>
            Remover o RDO de {formatDateOnly(rdo.data)}? A exclusão é definitiva e não pode ser desfeita. Depois disso
            será possível registrar outro RDO nessa data.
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
