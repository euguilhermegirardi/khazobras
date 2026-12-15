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
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { juntarRotulos } from '@/utils/modulos';
import {
  descreverClientes,
  MENSAGEM_FALHA_ENVIO,
  MENSAGEM_MODULOS_INVALIDOS,
  MENSAGEM_OBRA_NAO_ENCONTRADA,
  MENSAGEM_SEM_CLIENTE,
  MODULOS_NOTIFICAVEIS,
} from '../constants';
import { useNotificarCliente } from '../hooks';

interface NotificarConfirmDialogProps {
  obraId: string;
  /** Quantos clientes vão receber (da lista de destinatários). */
  totalClientes: number;
  /** Chaves marcadas (minúsculas). */
  modulos: string[];
  onClose: () => void;
  onDone: (enviadas: number) => void;
}

interface ErroEnvio {
  erro: MensagemErro;
  /** Só erro de servidor/rede merece "Tentar novamente"; os demais não mudam repetindo o envio. */
  repetivel: boolean;
}

const traduzirErro = (error: unknown): ErroEnvio => {
  if (error instanceof ApiError) {
    if (error.kind === 'conflict') return { erro: { message: MENSAGEM_SEM_CLIENTE }, repetivel: false };
    if (error.kind === 'validation') return { erro: { message: MENSAGEM_MODULOS_INVALIDOS }, repetivel: false };
    if (error.kind === 'not_found') return { erro: { message: MENSAGEM_OBRA_NAO_ENCONTRADA }, repetivel: false };
    if (error.kind === 'forbidden') return { erro: toMensagemErro(error, MENSAGEM_FALHA_ENVIO), repetivel: false };
  }
  return { erro: toMensagemErro(error, MENSAGEM_FALHA_ENVIO), repetivel: true };
};

/**
 * Confirmação do envio. Enquanto envia, o botão fica travado (trava síncrona, `useEnvioUnico`) e o diálogo não fecha
 * por Esc, clique fora nem pelo X: dois cliques criariam duas notificações por cliente. Em erro o diálogo continua
 * aberto e a seleção da página é preservada.
 */
export const NotificarConfirmDialog = ({
  obraId,
  totalClientes,
  modulos,
  onClose,
  onDone,
}: NotificarConfirmDialogProps) => {
  // Estados
  const [falha, setFalha] = useState<ErroEnvio | null>(null);
  // Hooks
  const notificar = useNotificarCliente(obraId);
  const { enviando, executar, concluir } = useEnvioUnico();
  const handleCloseAutoFocus = useDevolverFoco();

  // Constants derivadas (rótulos na ordem da sidebar do cliente)
  const rotulos = MODULOS_NOTIFICAVEIS.filter(({ chave }) => modulos.includes(chave)).map(({ label }) => label);

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open && !enviando) onClose();
  };

  const bloquearSeEnviando = (event: Event) => {
    if (enviando) event.preventDefault();
  };

  const handleConfirm = () =>
    void executar(async () => {
      setFalha(null);
      try {
        const resposta = await notificar.mutateAsync(modulos);
        concluir();
        onDone(resposta.enviadas);
      } catch (error) {
        setFalha(traduzirErro(error));
      }
    });

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        showCloseButton={!enviando}
        onCloseAutoFocus={handleCloseAutoFocus}
        onEscapeKeyDown={bloquearSeEnviando}
        onPointerDownOutside={bloquearSeEnviando}
        onInteractOutside={bloquearSeEnviando}
      >
        <DialogHeader>
          <DialogTitle>Notificar cliente</DialogTitle>
          <DialogDescription>
            Avisar {descreverClientes(totalClientes)} sobre: {juntarRotulos(rotulos)}?
          </DialogDescription>
        </DialogHeader>
        <p className="text-[13px] text-muted-foreground">O aviso aparece no sino do topo do site do cliente.</p>
        {falha && <ErroAlert erro={falha.erro} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={enviando}>
            {falha && !falha.repetivel ? 'Fechar' : 'Cancelar'}
          </Button>
          {(!falha || falha.repetivel) && (
            <Button type="button" onClick={handleConfirm} disabled={enviando}>
              {enviando ? 'Enviando…' : falha ? 'Tentar novamente' : 'Enviar aviso'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
