import { Building2 } from 'lucide-react';
import { useState } from 'react';
import { ErroAlert } from '@/components/ErroAlert';
import { ErrorState } from '@/components/ErrorState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { Usuario, UsuarioObra } from '@/interfaces/usuario';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { useDesvincularObra, useUsuario, useVincularObra } from '../hooks';
import { UsuarioObrasVincular } from './UsuarioObrasVincular';

interface UsuarioObrasDialogProps {
  usuario: Usuario;
  onClose: () => void;
}

const NAO_ENCONTRADO = 'Usuário ou obra não encontrado. Feche e atualize a página.';

/** Obras vinculadas a um usuário Cliente: lista, vincular e desvincular (com confirmação). */
export const UsuarioObrasDialog = ({ usuario, onClose }: UsuarioObrasDialogProps) => {
  // Estados
  const [desvinculando, setDesvinculando] = useState<UsuarioObra | null>(null);
  const [erro, setErro] = useState<MensagemErro | null>(null);
  // Hooks
  const { data, isPending, isError, error, refetch } = useUsuario(usuario.id);
  const vincular = useVincularObra(usuario.id);
  const desvincular = useDesvincularObra(usuario.id);
  const handleCloseAutoFocus = useDevolverFoco();

  // Constants derivadas
  const ocupado = vincular.isPending || desvincular.isPending;

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open) onClose();
  };

  const handleRetry = () => void refetch();

  const handleVincular = (obraId: string) => {
    setErro(null);
    setDesvinculando(null);
    vincular.mutate(obraId, {
      onError: (e) => setErro(toMensagemErro(e, 'Não foi possível vincular a obra. Tente novamente.', NAO_ENCONTRADO)),
    });
  };

  const handleAskUnlink = (obra: UsuarioObra) => {
    setErro(null);
    setDesvinculando(obra);
  };

  const handleCancelUnlink = () => setDesvinculando(null);

  const handleConfirmUnlink = () => {
    if (!desvinculando) return;
    setErro(null);
    desvincular.mutate(desvinculando.id, {
      onSuccess: () => setDesvinculando(null),
      onError: (e) => {
        setDesvinculando(null);
        setErro(toMensagemErro(e, 'Não foi possível desvincular a obra. Tente novamente.', NAO_ENCONTRADO));
      },
    });
  };

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Obras de {usuario.name}</DialogTitle>
          <DialogDescription>O cliente só enxerga as obras vinculadas à conta dele.</DialogDescription>
        </DialogHeader>

        {isPending && (
          <div role="status" className="grid gap-2">
            <span className="sr-only">Carregando obras do usuário…</span>
            <Skeleton className="h-9 rounded-md" />
            <Skeleton className="h-9 rounded-md" />
          </div>
        )}

        {isError && (
          <ErrorState
            error={error}
            fallbackMessage="Não foi possível carregar as obras do usuário."
            onRetry={handleRetry}
          />
        )}

        {data && (
          <div className="grid gap-3.5">
            {erro && <ErroAlert erro={erro} />}

            {desvinculando && (
              <Alert variant="warning">
                <AlertDescription>
                  <p className="font-medium break-words">Desvincular {desvinculando.nome}?</p>
                  <p className="mt-0.5">{usuario.name} deixa de ver esta obra.</p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={ocupado}
                      onClick={handleConfirmUnlink}
                    >
                      {desvincular.isPending ? 'Desvinculando…' : 'Desvincular'}
                    </Button>
                    <Button type="button" size="sm" variant="outline" disabled={ocupado} onClick={handleCancelUnlink}>
                      Cancelar
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {data.obras.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-card p-5 text-center text-muted-foreground">
                <p className="text-[13px] font-medium text-foreground">Nenhuma obra vinculada</p>
                <p className="mt-1 text-[13px]">Escolha uma obra abaixo para este cliente começar a acompanhá-la.</p>
              </div>
            ) : (
              <ul aria-label="Obras vinculadas" className="grid gap-1.5">
                {data.obras.map((obra) => (
                  <li key={obra.id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5">
                    <span className="flex min-w-0 items-center gap-2 text-[13px]">
                      <Building2 aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate" title={obra.nome}>
                        {obra.nome}
                      </span>
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={ocupado}
                      aria-label={`Desvincular ${obra.nome}`}
                      onClick={() => handleAskUnlink(obra)}
                    >
                      Desvincular
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <UsuarioObrasVincular vinculadas={data.obras} ocupado={ocupado} onVincular={handleVincular} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
