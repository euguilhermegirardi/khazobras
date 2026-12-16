import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { Oportunidade } from '@/interfaces/pipeline';
import { OportunidadeForm } from './OportunidadeForm';

interface OportunidadeDialogProps {
  /** Oportunidade em edição; `null` = nova. */
  oportunidade: Oportunidade | null;
  onClose: () => void;
  onSaved: (mensagem: string) => void;
}

/** Diálogo da oportunidade. Existe só enquanto aberto (o formulário é descartado ao fechar). */
export const OportunidadeDialog = ({ oportunidade, onClose, onSaved }: OportunidadeDialogProps) => {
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
          <DialogTitle>{oportunidade ? 'Editar oportunidade' : 'Adicionar oportunidade'}</DialogTitle>
          <DialogDescription>
            {oportunidade
              ? 'Altere os dados ou a etapa do funil.'
              : 'Informe o cliente potencial, a etapa do funil e, se já souber, o valor e a probabilidade.'}
          </DialogDescription>
        </DialogHeader>
        <OportunidadeForm oportunidade={oportunidade} onCancel={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
};
