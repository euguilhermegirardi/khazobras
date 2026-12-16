import { CircleCheck, Package, Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useValorComAtraso } from '@/hooks/useValorComAtraso';
import type { EstoqueFiltros, EstoqueItem } from '@/interfaces/estoque';
import { ApiError } from '@/services/apiClient';
import { BUSCA_DEBOUNCE_MS } from '../constants';
import { useEstoqueItens } from '../hooks';
import { EstoqueFiltros as EstoqueFiltrosCampo } from './EstoqueFiltros';
import { EstoqueItemDialog } from './EstoqueItemDialog';
import { EstoqueRemoverDialog } from './EstoqueRemoverDialog';
import { EstoqueTabela } from './EstoqueTabela';
import { HistoricoDialog } from './HistoricoDialog';
import { MovimentacaoDialog } from './MovimentacaoDialog';

interface EstoqueCardProps {
  obraId: string;
}

const MENSAGEM_ERRO = 'Não foi possível carregar os itens do estoque.';
const MENSAGEM_OBRA = 'Obra não encontrada ou sem acesso para o seu perfil.';

/** Itens de estoque da obra: busca, lista, adicionar, movimentar, histórico, editar e remover. */
export const EstoqueCard = ({ obraId }: EstoqueCardProps) => {
  // Estados
  const [busca, setBusca] = useState('');
  // `undefined` = diálogo fechado; `null` = novo item; um item = edição.
  const [editando, setEditando] = useState<EstoqueItem | null | undefined>(undefined);
  const [movimentando, setMovimentando] = useState<EstoqueItem | null>(null);
  const [consultando, setConsultando] = useState<EstoqueItem | null>(null);
  const [removendo, setRemovendo] = useState<EstoqueItem | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Hooks
  const buscaAplicada = useValorComAtraso(busca.trim(), BUSCA_DEBOUNCE_MS);
  const filtros: EstoqueFiltros = buscaAplicada !== '' ? { busca: buscaAplicada } : {};
  const { data, isPending, isError, error, refetch } = useEstoqueItens(obraId, filtros);

  // Constants derivadas
  const filtrando = buscaAplicada !== '';
  const erroDeObra = error instanceof ApiError && (error.kind === 'not_found' || error.kind === 'forbidden');
  // O diálogo de movimentação mostra o saldo mais recente da lista (o item guardado no clique pode estar velho).
  const itemMovimentando = movimentando ? (data?.find((i) => i.id === movimentando.id) ?? movimentando) : null;

  // Functions
  const handleRetry = () => void refetch();
  const handleLimparBusca = () => setBusca('');

  const handleAdicionar = () => {
    setFeedback(null);
    setEditando(null);
  };

  const handleEditar = (item: EstoqueItem) => {
    setFeedback(null);
    setEditando(item);
  };

  const handleMovimentar = (item: EstoqueItem) => {
    setFeedback(null);
    setMovimentando(item);
  };

  const handleHistorico = (item: EstoqueItem) => setConsultando(item);

  const handleRemover = (item: EstoqueItem) => {
    setFeedback(null);
    setRemovendo(item);
  };

  const handleCloseEdicao = () => setEditando(undefined);
  const handleCloseMovimentacao = () => setMovimentando(null);
  const handleCloseHistorico = () => setConsultando(null);
  const handleCloseRemocao = () => setRemovendo(null);

  const handleEdicaoSaved = (mensagem: string) => {
    setEditando(undefined);
    setFeedback(mensagem);
  };

  const handleMovimentacaoSaved = (mensagem: string) => {
    setMovimentando(null);
    setFeedback(mensagem);
  };

  const handleRemocaoDone = (mensagem: string) => {
    setRemovendo(null);
    setFeedback(mensagem);
  };

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Package aria-hidden />
          Itens da obra
        </CardTitle>
        {!isPending && !isError && (
          <CardAction>
            <Button type="button" size="sm" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar item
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

        <EstoqueFiltrosCampo busca={busca} onBuscaChange={setBusca} />

        {isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando itens do estoque…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        )}

        {isError && erroDeObra && (
          <Alert variant="danger" role="alert">
            <TriangleAlert aria-hidden />
            <AlertDescription>
              {MENSAGEM_OBRA}{' '}
              <Link to="/admin" className="font-medium underline underline-offset-2">
                Voltar às obras
              </Link>
            </AlertDescription>
          </Alert>
        )}

        {isError && !erroDeObra && <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />}

        {!isError && data && data.length === 0 && !filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum item em estoque nesta obra</p>
            <p className="mt-1 text-[13px]">Adicione o primeiro material e registre as entradas e saídas dele.</p>
            <Button type="button" size="sm" className="mt-3" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar item
            </Button>
          </div>
        )}

        {!isError && data && data.length === 0 && filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum item com essa busca</p>
            <p className="mt-1 text-[13px]">Mude o texto da busca para ver outros itens.</p>
            <Button type="button" size="sm" variant="outline" className="mt-3" onClick={handleLimparBusca}>
              Limpar busca
            </Button>
          </div>
        )}

        {!isError && data && data.length > 0 && (
          <EstoqueTabela
            itens={data}
            onMovimentar={handleMovimentar}
            onHistorico={handleHistorico}
            onEditar={handleEditar}
            onRemover={handleRemover}
          />
        )}
      </CardContent>

      {editando !== undefined && (
        <EstoqueItemDialog obraId={obraId} item={editando} onClose={handleCloseEdicao} onSaved={handleEdicaoSaved} />
      )}
      {itemMovimentando && (
        <MovimentacaoDialog
          obraId={obraId}
          item={itemMovimentando}
          onClose={handleCloseMovimentacao}
          onSaved={handleMovimentacaoSaved}
        />
      )}
      {consultando && <HistoricoDialog obraId={obraId} item={consultando} onClose={handleCloseHistorico} />}
      {removendo && (
        <EstoqueRemoverDialog
          obraId={obraId}
          item={removendo}
          onClose={handleCloseRemocao}
          onDone={handleRemocaoDone}
        />
      )}
    </Card>
  );
};
