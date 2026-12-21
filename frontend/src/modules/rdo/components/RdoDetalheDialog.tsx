import { ErrorState } from '@/components/ErrorState';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDevolverFoco } from '@/hooks/useDevolverFoco';
import type { RdoResumo } from '@/interfaces/rdo';
import { formatDateOnly, formatDateTime, formatWeekdayLong } from '@/utils/dates';
import { useRdoDetalhe } from '../hooks';
import { RdoClima } from './RdoClima';
import { RdoCondicaoBadge } from './RdoCondicaoBadge';
import { RdoTextoBloco } from './RdoTextoBloco';

interface RdoDetalheDialogProps {
  obraId: string;
  /** Linha da lista que foi aberta (dá a data para o título enquanto o detalhe carrega). */
  rdo: RdoResumo;
  onClose: () => void;
}

const MENSAGEM_ERRO = 'Não foi possível carregar o RDO.';

/** Detalhe do RDO, somente leitura: clima, condição, equipe em tabela, textos, autor e datas de registro. */
export const RdoDetalheDialog = ({ obraId, rdo, onClose }: RdoDetalheDialogProps) => {
  // Hooks
  const handleCloseAutoFocus = useDevolverFoco();
  const { data, isPending, isError, error, refetch } = useRdoDetalhe(obraId, rdo.id);

  // Constants derivadas
  const dataTexto = formatDateOnly(rdo.data);

  // Functions
  const handleOpenChange = (open: boolean) => {
    if (!open) onClose();
  };
  const handleRetry = () => void refetch();

  // Return
  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl" onCloseAutoFocus={handleCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>RDO de {dataTexto}</DialogTitle>
          <DialogDescription>
            Diário de {dataTexto} ({formatWeekdayLong(rdo.data)}), somente leitura
          </DialogDescription>
        </DialogHeader>

        {isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando RDO…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-24" />
            <Skeleton className="h-16" />
          </div>
        )}

        {isError && <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />}

        {data && (
          <div className="flex flex-col gap-3.5">
            <dl className="grid gap-3.5 sm:grid-cols-3">
              <div className="flex flex-col gap-1">
                <dt className="text-[11px] font-medium text-muted-foreground">Clima da manhã</dt>
                <dd className="text-[13px]">
                  <RdoClima clima={data.climaManha} />
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-[11px] font-medium text-muted-foreground">Clima da tarde</dt>
                <dd className="text-[13px]">
                  <RdoClima clima={data.climaTarde} />
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-[11px] font-medium text-muted-foreground">Condição de trabalho</dt>
                <dd>
                  <RdoCondicaoBadge condicao={data.condicaoTrabalho} />
                </dd>
              </div>
            </dl>

            <div className="flex flex-col gap-1">
              <h3 className="text-[11px] font-medium text-muted-foreground">Equipe presente</h3>
              {data.equipe.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">Nenhuma função informada.</p>
              ) : (
                <Table className="[&_td]:px-2 [&_th]:px-2">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Função</TableHead>
                      <TableHead className="w-28 text-right">Pessoas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.equipe.map((item) => (
                      <TableRow key={item.funcao}>
                        <TableCell className="break-words">{item.funcao}</TableCell>
                        <TableCell className="text-right tabular-nums">{item.quantidade}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell className="font-medium">Total de pessoas</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{data.totalPessoas}</TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              )}
            </div>

            <RdoTextoBloco titulo="Serviços executados" texto={data.servicosExecutados} />
            <RdoTextoBloco titulo="Ocorrências" texto={data.ocorrencias} />
            <RdoTextoBloco titulo="Observações" texto={data.observacoes} />

            <p className="text-[11px] text-muted-foreground">
              Registrado por {data.criadoPor ?? 'autor não informado'} em {formatDateTime(data.createdAt)}. Última
              atualização em {formatDateTime(data.updatedAt)}.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
