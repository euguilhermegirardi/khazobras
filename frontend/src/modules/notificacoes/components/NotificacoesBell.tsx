import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useMarcarNotificacaoLida, useMinhasNotificacoes } from '../hooks';
import { NotificacaoItem } from './NotificacaoItem';
import { ErrorState } from '@/components/ErrorState';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import type { Notificacao } from '@/interfaces/notificacao';

const LIMITE_BADGE = 9;

/** Sino do topbar da visão cliente (SPEC §5): badge de não lidas + painel com a lista. */
export const NotificacoesBell = () => {
  // Estados
  const [aberto, setAberto] = useState(false);
  // Hooks
  const { data, isPending, isError, error, refetch } = useMinhasNotificacoes();
  const marcarLida = useMarcarNotificacaoLida();
  // Constants derivadas
  const ordenadas = [...(data ?? [])].sort((a, b) => Date.parse(b.enviadoAt) - Date.parse(a.enviadoAt));
  const naoLidas = ordenadas.filter((n) => n.lidaAt === null).length;
  const badge = naoLidas > LIMITE_BADGE ? `${LIMITE_BADGE}+` : String(naoLidas);
  const rotulo = naoLidas === 0 ? 'Notificações' : `Notificações, ${naoLidas} não lida${naoLidas === 1 ? '' : 's'}`;
  // Functions
  const handleOpen = (notificacao: Notificacao) => {
    if (notificacao.lidaAt === null) marcarLida.mutate(notificacao.id);
    setAberto(false);
  };
  const handleRetry = () => void refetch();

  // Return
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-label={rotulo} className="relative">
          <Bell aria-hidden />
          {naoLidas > 0 && (
            <span
              data-testid="notificacoes-badge"
              aria-hidden
              className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-danger bg-danger-soft px-1 text-[10px] leading-none font-semibold text-danger-soft-foreground"
            >
              {badge}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-2">
        <p className="px-2.5 pt-1 pb-2 text-[13px] font-medium">Notificações</p>
        {isPending && (
          <div aria-label="Carregando notificações" className="flex flex-col gap-2 px-2.5 pb-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        )}
        {isError && (
          <ErrorState
            error={error}
            fallbackMessage="Não foi possível carregar as notificações."
            onRetry={handleRetry}
          />
        )}
        {data && ordenadas.length === 0 && (
          <p className="px-2.5 pb-3 text-[13px] text-muted-foreground">Você não tem notificações.</p>
        )}
        {data && ordenadas.length > 0 && (
          <ul aria-label="Lista de notificações" className="flex max-h-96 flex-col gap-1 overflow-y-auto px-1 py-1">
            {ordenadas.map((notificacao) => (
              <NotificacaoItem key={notificacao.id} notificacao={notificacao} onOpen={handleOpen} />
            ))}
          </ul>
        )}
        {marcarLida.isError && (
          <p role="alert" className="px-2.5 pt-2 text-[11px] text-danger">
            Não foi possível marcar como lida. Tente novamente.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
};
