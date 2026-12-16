import { CircleCheck, Funnel, Plus } from 'lucide-react';
import { useState } from 'react';
import { ErroAlert } from '@/components/ErroAlert';
import { ErrorState } from '@/components/ErrorState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useValorComAtraso } from '@/hooks/useValorComAtraso';
import type { Oportunidade, PipelineEtapaRequest, PipelineFiltros as Filtros } from '@/interfaces/pipeline';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { BUSCA_DEBOUNCE_MS, ETAPA_TODAS } from '../constants';
import { useAtualizarOportunidade, usePipeline } from '../hooks';
import { toMoverBody } from '../oportunidadeForm';
import { OportunidadeDialog } from './OportunidadeDialog';
import { OportunidadeRemoverDialog } from './OportunidadeRemoverDialog';
import { PipelineFiltros } from './PipelineFiltros';
import { PipelineTabela } from './PipelineTabela';

const MENSAGEM_ERRO = 'Não foi possível carregar o pipeline.';
const MENSAGEM_MOVER = 'Não foi possível mover a oportunidade. Tente novamente.';
const MOVER_NAO_ENCONTRADO = 'Oportunidade não encontrada: ela pode ter sido removida. A lista foi atualizada.';

/** Funil de oportunidades: filtros, lista, adicionar, mover de etapa, editar e remover (com confirmação). */
export const PipelineCard = () => {
  // Estados
  const [busca, setBusca] = useState('');
  const [etapa, setEtapa] = useState(ETAPA_TODAS);
  // `undefined` = diálogo fechado; `null` = nova oportunidade; uma oportunidade = edição.
  const [editando, setEditando] = useState<Oportunidade | null | undefined>(undefined);
  const [removendo, setRemovendo] = useState<Oportunidade | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [erroMover, setErroMover] = useState<MensagemErro | null>(null);
  // Hooks
  const buscaAplicada = useValorComAtraso(busca.trim(), BUSCA_DEBOUNCE_MS);
  const filtros: Filtros = {
    ...(buscaAplicada !== '' && { busca: buscaAplicada }),
    ...(etapa !== ETAPA_TODAS && { etapa: etapa as PipelineEtapaRequest }),
  };
  const { data, isPending, isError, error, refetch } = usePipeline(filtros);
  const atualizar = useAtualizarOportunidade();

  // Constants derivadas
  const filtrando = Object.keys(filtros).length > 0;

  // Functions
  const handleRetry = () => void refetch();

  const handleLimparBusca = () => {
    setBusca('');
    setEtapa(ETAPA_TODAS);
  };

  const handleAdicionar = () => {
    setFeedback(null);
    setErroMover(null);
    setEditando(null);
  };

  const handleEditar = (oportunidade: Oportunidade) => {
    setFeedback(null);
    setErroMover(null);
    setEditando(oportunidade);
  };

  const handleRemover = (oportunidade: Oportunidade) => {
    setFeedback(null);
    setErroMover(null);
    setRemovendo(oportunidade);
  };

  /** O PUT é substituição completa: reenvia nome, valor e probabilidade atuais com a etapa nova. */
  const handleMover = async (oportunidade: Oportunidade, nova: PipelineEtapaRequest) => {
    setFeedback(null);
    setErroMover(null);
    try {
      await atualizar.mutateAsync({ id: oportunidade.id, body: toMoverBody(oportunidade, nova) });
      setFeedback('Oportunidade movida.');
    } catch (erro) {
      setErroMover(toMensagemErro(erro, MENSAGEM_MOVER, MOVER_NAO_ENCONTRADO));
    }
  };

  const handleMoverClick = (oportunidade: Oportunidade, nova: PipelineEtapaRequest) =>
    void handleMover(oportunidade, nova);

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
          <Funnel aria-hidden />
          Oportunidades
        </CardTitle>
        {!isPending && !isError && (
          <CardAction>
            <Button type="button" size="sm" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar oportunidade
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
        {erroMover && <ErroAlert erro={erroMover} />}

        <PipelineFiltros busca={busca} etapa={etapa} onBuscaChange={setBusca} onEtapaChange={setEtapa} />

        {isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando oportunidades…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        )}

        {isError && <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />}

        {!isError && data && data.length === 0 && !filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhuma oportunidade no pipeline</p>
            <p className="mt-1 text-[13px]">Cadastre o primeiro cliente potencial para acompanhar o funil.</p>
            <Button type="button" size="sm" className="mt-3" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar oportunidade
            </Button>
          </div>
        )}

        {!isError && data && data.length === 0 && filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhuma oportunidade com esses filtros</p>
            <p className="mt-1 text-[13px]">Mude a busca ou a etapa para ver outras oportunidades.</p>
            <Button type="button" size="sm" variant="outline" className="mt-3" onClick={handleLimparBusca}>
              Limpar busca
            </Button>
          </div>
        )}

        {!isError && data && data.length > 0 && (
          <PipelineTabela
            oportunidades={data}
            movendo={atualizar.isPending}
            onMover={handleMoverClick}
            onEditar={handleEditar}
            onRemover={handleRemover}
          />
        )}
      </CardContent>

      {editando !== undefined && (
        <OportunidadeDialog oportunidade={editando} onClose={handleCloseEdicao} onSaved={handleEdicaoSaved} />
      )}
      {removendo && (
        <OportunidadeRemoverDialog oportunidade={removendo} onClose={handleCloseRemocao} onDone={handleRemocaoDone} />
      )}
    </Card>
  );
};
