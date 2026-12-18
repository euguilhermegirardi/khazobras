import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { ProximaAcao } from '@/interfaces/proximasAcoes';
import { ProximaAcaoForm } from './ProximaAcaoForm';

interface ProximaAcaoDialogProps {
  obraId: string;
  /** Ação em edição; `null` = nova. */
  acao: ProximaAcao | null;
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

/** Diálogo da ação. Existe só enquanto aberto (o formulário é descartado ao fechar). */
export const ProximaAcaoDialog = ({ obraId, acao, onClose, onSaved }: ProximaAcaoDialogProps) => {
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
          <DialogTitle>{acao ? 'Editar ação' : 'Adicionar ação'}</DialogTitle>
          <DialogDescription>
            {acao
              ? 'Altere a descrição, o responsável, o prazo ou o status.'
              : 'Descreva a ação e, se já souber, o responsável e o prazo.'}
          </DialogDescription>
        </DialogHeader>
        <ProximaAcaoForm obraId={obraId} acao={acao} onCancel={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
};
