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
import type { RegistroAuditoria } from '@/interfaces/auditoria';
import { formatDateTime } from '@/utils/dates';
import { autorDe } from '../autor';
import { rotuloAcao, rotuloEntidade } from '../constants';
import { montarDetalhes } from '../detalhes';
import { DetalhesArvore } from './DetalhesArvore';

interface HistoricoDetalhesDialogProps {
  registro: RegistroAuditoria;
  onClose: () => void;
}

/** Registro do log somente para leitura: quem, quando, entidade e os `detalhes` (já mascarados pelo backend). */
export const HistoricoDetalhesDialog = ({ registro, onClose }: HistoricoDetalhesDialogProps) => {
  // Hooks
  const handleCloseAutoFocus = useDevolverFoco();

  // Constants derivadas
  const autor = autorDe(registro);
  const acao = rotuloAcao(registro.acao);
  const nos = montarDetalhes(registro.detalhes);

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open) onClose();
  };

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Detalhes do registro</DialogTitle>
          <DialogDescription>
            {acao} · {formatDateTime(registro.createdAt)}
          </DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
          <dt className="text-muted-foreground">Quem</dt>
          <dd className="break-words">
            {autor.nome}
            {autor.email && <span className="block text-xs text-muted-foreground">{autor.email}</span>}
          </dd>
          <dt className="text-muted-foreground">Ação</dt>
          <dd className="break-words">
            {acao}
            {acao !== registro.acao && (
              <span className="block font-mono text-xs break-all text-muted-foreground">{registro.acao}</span>
            )}
          </dd>
          <dt className="text-muted-foreground">Entidade</dt>
          <dd className="break-words">
            {rotuloEntidade(registro.entidade)}
            {rotuloEntidade(registro.entidade) !== registro.entidade && (
              <span className="block font-mono text-xs break-all text-muted-foreground">{registro.entidade}</span>
            )}
          </dd>
          <dt className="text-muted-foreground">ID da entidade</dt>
          <dd className="font-mono text-xs break-all">{registro.entidadeId ?? '—'}</dd>
          <dt className="text-muted-foreground">ID do registro</dt>
          <dd className="font-mono text-xs break-all">{registro.id}</dd>
        </dl>

        <div className="border-t pt-3">
          <h3 className="mb-2 text-[13px] font-medium">Detalhes</h3>
          {nos.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Sem detalhes registrados.</p>
          ) : (
            <DetalhesArvore nos={nos} />
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
