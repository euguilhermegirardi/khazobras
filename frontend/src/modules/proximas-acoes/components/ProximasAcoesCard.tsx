import { CircleCheck, ListChecks, Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { ErroAlert } from '@/components/ErroAlert';
import { ErrorState } from '@/components/ErrorState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useValorComAtraso } from '@/hooks/useValorComAtraso';
import type {
  ProximaAcao,
  ProximaAcaoStatusRequest,
  ProximasAcoesFiltros as Filtros,
} from '@/interfaces/proximasAcoes';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { ACOES_TETO, BUSCA_DEBOUNCE_MS, STATUS_TODOS } from '../constants';
import { useAtualizarProximaAcao, useProximasAcoes } from '../hooks';
import { toStatusBody } from '../proximaAcaoForm';
import { ProximaAcaoDialog } from './ProximaAcaoDialog';
import { ProximaAcaoRemoverDialog } from './ProximaAcaoRemoverDialog';
import { ProximasAcoesFiltros } from './ProximasAcoesFiltros';
import { ProximasAcoesTabela } from './ProximasAcoesTabela';

interface ProximasAcoesCardProps {
  obraId: string;
}

const MENSAGEM_ERRO = 'Não foi possível carregar as próximas ações.';
const MENSAGEM_TROCA = 'Não foi possível alterar o status da ação. Tente novamente.';
const TROCA_NAO_ENCONTRADA = 'Ação não encontrada: ela pode ter sido removida. A lista foi atualizada.';

/** Lista de ações da obra: filtros, tabela, adicionar, trocar status, editar e excluir (com confirmação). */
export const ProximasAcoesCard = ({ obraId }: ProximasAcoesCardProps) => {
  // Estados
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState(STATUS_TODOS);
  // `undefined` = diálogo fechado; `null` = nova ação; uma ação = edição.
  const [editando, setEditando] = useState<ProximaAcao | null | undefined>(undefined);
  const [removendo, setRemovendo] = useState<ProximaAcao | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [erroTroca, setErroTroca] = useState<MensagemErro | null>(null);
  // Hooks
  const buscaAplicada = useValorComAtraso(busca.trim(), BUSCA_DEBOUNCE_MS);
  const filtros: Filtros = {
    ...(buscaAplicada !== '' && { busca: buscaAplicada }),
    ...(status !== STATUS_TODOS && { status: status as ProximaAcaoStatusRequest }),
  };
  const { data, isPending, isError, error, refetch } = useProximasAcoes(obraId, filtros);
  const atualizar = useAtualizarProximaAcao(obraId);

  // Constants derivadas
  const filtrando = Object.keys(filtros).length > 0;
  const noTeto = (data?.length ?? 0) >= ACOES_TETO;

  // Functions
  const handleRetry = () => void refetch();

  const handleLimparFiltros = () => {
    setBusca('');
    setStatus(STATUS_TODOS);
  };

  const limparMensagens = () => {
    setFeedback(null);
    setErroTroca(null);
  };

  const handleAdicionar = () => {
    limparMensagens();
    setEditando(null);
  };

  const handleEditar = (acao: ProximaAcao) => {
    limparMensagens();
    setEditando(acao);
  };

  const handleRemover = (acao: ProximaAcao) => {
    limparMensagens();
    setRemovendo(acao);
  };

  /** O PUT é substituição completa: reenvia descrição, responsável e prazo atuais com o status novo. */
  const handleTrocarStatus = async (acao: ProximaAcao, novo: ProximaAcaoStatusRequest) => {
    limparMensagens();
    try {
      await atualizar.mutateAsync({ id: acao.id, body: toStatusBody(acao, novo) });
      setFeedback('Status atualizado.');
    } catch (erro) {
      setErroTroca(toMensagemErro(erro, MENSAGEM_TROCA, TROCA_NAO_ENCONTRADA));
    }
  };

  const handleTrocarStatusClick = (acao: ProximaAcao, novo: ProximaAcaoStatusRequest) =>
    void handleTrocarStatus(acao, novo);

  const handleCloseEdicao = () => setEditando(undefined);

  const handleEdicaoSaved = (mensagem: string) => {
    setEditando(undefined);
    setFeedback(mensagem);
  };

  const handleCloseRemocao = () => setRemovendo(null);

  const handleRemocaoDone = (mensagem: string) => {
    setRemovendo(null);
    setFeedback(mensagem);
  };

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <ListChecks aria-hidden />
          Ações da obra
        </CardTitle>
        {!isPending && !isError && (
          <CardAction>
            <Button type="button" size="sm" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar ação
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {feedback && (
          <Alert variant="success" role="status">
            <CircleCheck aria-hidden />
            <AlertDescription>{feedback}</AlertDescription>
          </Alert>
        )}
        {erroTroca && <ErroAlert erro={erroTroca} />}

        <ProximasAcoesFiltros busca={busca} status={status} onBuscaChange={setBusca} onStatusChange={setStatus} />

        {isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando ações…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        )}

        {isError && <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />}

        {!isError && data && data.length === 0 && !filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhuma ação cadastrada para esta obra</p>
            <p className="mt-1 text-[13px]">Registre a primeira ação para acompanhar responsáveis e prazos.</p>
            <Button type="button" size="sm" className="mt-3" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar ação
            </Button>
          </div>
        )}

        {!isError && data && data.length === 0 && filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhuma ação com esses filtros</p>
            <p className="mt-1 text-[13px]">Mude a busca ou o status para ver outras ações.</p>
            <Button type="button" size="sm" variant="outline" className="mt-3" onClick={handleLimparFiltros}>
              Limpar filtros
            </Button>
          </div>
        )}

        {!isError && noTeto && (
          <Alert variant="warning">
            <TriangleAlert aria-hidden />
            <AlertDescription>
              A lista mostra no máximo {ACOES_TETO} ações. Use a busca ou o filtro de status para ver as demais.
            </AlertDescription>
          </Alert>
        )}

        {!isError && data && data.length > 0 && (
          <ProximasAcoesTabela
            acoes={data}
            trocando={atualizar.isPending}
            onTrocarStatus={handleTrocarStatusClick}
            onEditar={handleEditar}
            onRemover={handleRemover}
          />
        )}
      </CardContent>

      {editando !== undefined && (
        <ProximaAcaoDialog obraId={obraId} acao={editando} onClose={handleCloseEdicao} onSaved={handleEdicaoSaved} />
      )}
      {removendo && (
        <ProximaAcaoRemoverDialog
          obraId={obraId}
          acao={removendo}
          onClose={handleCloseRemocao}
          onDone={handleRemocaoDone}
        />
      )}
    </Card>
  );
};
