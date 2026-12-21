import { useEffect, useRef, useState } from 'react';
import { CircleCheck, Loader2 } from 'lucide-react';
import { ErroAlert } from '@/components/ErroAlert';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import { TEXTO_CONFIRMACAO, TEXTO_GERANDO, TEXTO_SUCESSO, TITULO_DIALOGO } from '../constants';
import { traduzirErroGeracao, type ErroGeracao } from '../erros';
import { useGerarRelatorioConsolidado } from '../hooks';

interface GerarRelatorioDialogProps {
  obraId: string;
  onClose: () => void;
}

/**
 * Confirmação e acompanhamento da geração. Enquanto gera: botão travado (`useEnvioUnico`), indicador de progresso e o
 * diálogo não fecha por clique fora. "Cancelar", Esc e o X abortam a requisição. Sucesso e erro aparecem no próprio
 * diálogo, com "Gerar de novo" / "Tentar novamente".
 */
export const GerarRelatorioDialog = ({ obraId, onClose }: GerarRelatorioDialogProps) => {
  // Estados
  const [falha, setFalha] = useState<ErroGeracao | null>(null);
  const [concluido, setConcluido] = useState(false);
  // Hooks
  const gerar = useGerarRelatorioConsolidado(obraId);
  const { enviando, executar } = useEnvioUnico();
  const handleCloseAutoFocus = useDevolverFoco();
  const controle = useRef<AbortController | null>(null);

  // Functions
  const abortar = () => controle.current?.abort();

  const handleClose = () => {
    abortar();
    onClose();
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) handleClose();
  };

  const bloquearClickFora = (event: Event) => event.preventDefault();

  const handleGerar = () =>
    void executar(async () => {
      const abort = new AbortController();
      controle.current = abort;
      setFalha(null);
      setConcluido(false);
      try {
        await gerar.mutateAsync(abort.signal);
        setConcluido(true);
      } catch (error) {
        if (!abort.signal.aborted) setFalha(traduzirErroGeracao(error));
      }
    });

  // Effects (fechar a tela no meio da geração cancela a requisição)
  useEffect(
    () => () => {
      controle.current?.abort();
    },
    [],
  );

  // Return
  const podeRepetir = !falha || falha.repetivel;
  const rotuloGerar = falha ? 'Tentar novamente' : concluido ? 'Gerar de novo' : 'Gerar PDF';

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        aria-busy={enviando}
        onCloseAutoFocus={handleCloseAutoFocus}
        onPointerDownOutside={bloquearClickFora}
        onInteractOutside={bloquearClickFora}
      >
        <DialogHeader>
          <DialogTitle>{TITULO_DIALOGO}</DialogTitle>
          <DialogDescription>{TEXTO_CONFIRMACAO}</DialogDescription>
        </DialogHeader>
        {enviando && (
          <div role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            <span>{TEXTO_GERANDO}</span>
          </div>
        )}
        {concluido && !enviando && (
          <Alert variant="success">
            <CircleCheck aria-hidden />
            <AlertDescription>
              <p>{TEXTO_SUCESSO}</p>
            </AlertDescription>
          </Alert>
        )}
        {falha && !enviando && <ErroAlert erro={falha.erro} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleClose}>
            {enviando ? 'Cancelar' : concluido || (falha && !falha.repetivel) ? 'Fechar' : 'Cancelar'}
          </Button>
          {podeRepetir && (
            <Button type="button" onClick={handleGerar} disabled={enviando}>
              {enviando ? 'Gerando…' : rotuloGerar}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
