import { Link } from 'react-router-dom';
import type { Notificacao } from '@/interfaces/notificacao';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/dates';
import { descreverNotificacao } from '@/utils/modulos';

interface NotificacaoItemProps {
  notificacao: Notificacao;
  /** Chamado ao clicar; o pai marca como lida (se ainda não for) e fecha o painel. */
  onOpen: (notificacao: Notificacao) => void;
}

export const NotificacaoItem = ({ notificacao, onOpen }: NotificacaoItemProps) => {
  // Constants derivadas
  const naoLida = notificacao.lidaAt === null;

  // Return
  return (
    <li>
      <Link
        to={`/cliente/obras/${encodeURIComponent(notificacao.obraId)}`}
        onClick={() => onOpen(notificacao)}
        className={cn(
          'flex items-start gap-2.5 rounded-md px-2.5 py-2 text-[13px] outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50',
          naoLida && 'bg-info-soft text-info-soft-foreground hover:bg-info/25',
        )}
      >
        <span
          aria-hidden
          className={cn('mt-1.5 size-2 shrink-0 rounded-full', naoLida ? 'bg-info' : 'bg-transparent')}
        />
        <span className="min-w-0 flex-1">
          <span className={cn('block break-words', naoLida ? 'font-medium' : 'text-foreground')}>
            {descreverNotificacao(notificacao.modulos)}
          </span>
          <span className={cn('block text-[11px]', naoLida ? 'text-info-soft-foreground' : 'text-muted-foreground')}>
            {formatDateTime(notificacao.enviadoAt)}
            <span className="sr-only">{naoLida ? ' (não lida)' : ' (lida)'}</span>
          </span>
        </span>
      </Link>
    </li>
  );
};
