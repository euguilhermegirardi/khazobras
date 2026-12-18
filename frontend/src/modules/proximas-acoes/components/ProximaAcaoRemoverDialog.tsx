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
import type { ProximaAcao } from '@/interfaces/proximasAcoes';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { useRemoverProximaAcao } from '../hooks';

interface ProximaAcaoRemoverDialogProps {
  obraId: string;
  acao: ProximaAcao;
  onClose: () => void;
  onDone: (mensagem: string) => void;
}

const NAO_ENCONTRADO = 'Ação não encontrada: ela já pode ter sido removida. Feche e confira a lista.';

/** Confirmação de exclusão (definitiva). */
export const ProximaAcaoRemoverDialog = ({ obraId, acao, onClose, onDone }: ProximaAcaoRemoverDialogProps) => {
  // Estados
  const [erro, setErro] = useState<MensagemErro | null>(null);
  // Hooks
  const remover = useRemoverProximaAcao(obraId);
  const handleCloseAutoFocus = useDevolverFoco();

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open && !remover.isPending) onClose();
  };

  const handleConfirm = async () => {
    setErro(null);
    try {
      await remover.mutateAsync(acao.id);
      onDone('Ação excluída.');
    } catch (error) {
      setErro(toMensagemErro(error, 'Não foi possível excluir a ação. Tente novamente.', NAO_ENCONTRADO));
    }
  };

  const handleConfirmClick = () => void handleConfirm();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Excluir ação</DialogTitle>
          <DialogDescription>
            Excluir a ação “{acao.descricao}”? A exclusão é definitiva e não pode ser desfeita.
          </DialogDescription>
        </DialogHeader>
        {erro && <ErroAlert erro={erro} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={remover.isPending}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" onClick={handleConfirmClick} disabled={remover.isPending}>
            {remover.isPending ? 'Excluindo…' : 'Excluir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
