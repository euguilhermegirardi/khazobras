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
import type { Usuario } from '@/interfaces/usuario';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { MENSAGEM_CONFLITO_ATIVO } from '../constants';
import { useAlterarAtivo } from '../hooks';

interface UsuarioAtivoDialogProps {
  usuario: Usuario;
  onClose: () => void;
  onDone: (mensagem: string) => void;
}

const NAO_ENCONTRADO = 'Usuário não encontrado. Feche e atualize a página.';

/** Confirmação de desativar/reativar. O 409 (a si mesmo, último Master ativo) aparece aqui, sem fechar o diálogo. */
export const UsuarioAtivoDialog = ({ usuario, onClose, onDone }: UsuarioAtivoDialogProps) => {
  // Estados
  const [erro, setErro] = useState<MensagemErro | null>(null);
  // Hooks
  const alterar = useAlterarAtivo();
  const handleCloseAutoFocus = useDevolverFoco();

  // Constants derivadas
  const desativando = usuario.isActive;
  const verbo = desativando ? 'Desativar' : 'Reativar';

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open && !alterar.isPending) onClose();
  };

  const handleConfirm = async () => {
    setErro(null);
    try {
      await alterar.mutateAsync({ id: usuario.id, isActive: !usuario.isActive });
      onDone(desativando ? 'Usuário desativado.' : 'Usuário reativado.');
    } catch (error) {
      if (error instanceof ApiError && error.kind === 'conflict') setErro({ message: MENSAGEM_CONFLITO_ATIVO });
      else
        setErro(
          toMensagemErro(error, `Não foi possível ${verbo.toLowerCase()} o usuário. Tente novamente.`, NAO_ENCONTRADO),
        );
    }
  };

  const handleConfirmClick = () => void handleConfirm();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{verbo} usuário</DialogTitle>
          <DialogDescription>
            {desativando
              ? `${usuario.name} não conseguirá mais entrar no sistema. Sessões já abertas podem continuar ativas até expirarem.`
              : `${usuario.name} poderá entrar no sistema novamente.`}
          </DialogDescription>
        </DialogHeader>
        {erro && <ErroAlert erro={erro} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={alterar.isPending}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant={desativando ? 'destructive' : 'default'}
            onClick={handleConfirmClick}
            disabled={alterar.isPending}
          >
            {alterar.isPending ? 'Salvando…' : verbo}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
