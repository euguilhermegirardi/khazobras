import { CircleCheck, HardHat, Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useValorComAtraso } from '@/hooks/useValorComAtraso';
import type { Prestador, PrestadorFiltros } from '@/interfaces/prestadores';
import { ApiError } from '@/services/apiClient';
import { BUSCA_DEBOUNCE_MS } from '../constants';
import { usePrestadores } from '../hooks';
import { PrestadorDialog } from './PrestadorDialog';
import { PrestadorRemoverDialog } from './PrestadorRemoverDialog';
import { PrestadoresFiltros } from './PrestadoresFiltros';
import { PrestadoresTabela } from './PrestadoresTabela';

interface PrestadoresCardProps {
  obraId: string;
}

const MENSAGEM_ERRO = 'Não foi possível carregar os prestadores.';
const MENSAGEM_OBRA = 'Obra não encontrada ou sem acesso para o seu perfil.';

/** Prestadores da obra: busca, lista, adicionar, editar e remover (com confirmação). */
export const PrestadoresCard = ({ obraId }: PrestadoresCardProps) => {
  // Estados
  const [busca, setBusca] = useState('');
  // `undefined` = diálogo fechado; `null` = novo prestador; um prestador = edição.
  const [editando, setEditando] = useState<Prestador | null | undefined>(undefined);
  const [removendo, setRemovendo] = useState<Prestador | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Hooks
  const buscaAplicada = useValorComAtraso(busca.trim(), BUSCA_DEBOUNCE_MS);
  const filtros: PrestadorFiltros = buscaAplicada !== '' ? { busca: buscaAplicada } : {};
  const { data, isPending, isError, error, refetch } = usePrestadores(obraId, filtros);

  // Constants derivadas
  const filtrando = buscaAplicada !== '';
  const erroDeObra = error instanceof ApiError && (error.kind === 'not_found' || error.kind === 'forbidden');

  // Functions
  const handleRetry = () => void refetch();
  const handleLimparBusca = () => setBusca('');

  const handleAdicionar = () => {
    setFeedback(null);
    setEditando(null);
  };

  const handleEditar = (prestador: Prestador) => {
    setFeedback(null);
    setEditando(prestador);
  };

  const handleRemover = (prestador: Prestador) => {
    setFeedback(null);
    setRemovendo(prestador);
  };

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
          <HardHat aria-hidden />
          Prestadores da obra
        </CardTitle>
        {!isPending && !isError && (
          <CardAction>
            <Button type="button" size="sm" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar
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

        <PrestadoresFiltros busca={busca} onBuscaChange={setBusca} />

        {isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando prestadores…</span>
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
            <p className="text-[13px] font-medium text-foreground">Nenhum prestador cadastrado nesta obra</p>
            <p className="mt-1 text-[13px]">Cadastre o primeiro para registrar a função e o valor do contrato.</p>
            <Button type="button" size="sm" className="mt-3" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar prestador
            </Button>
          </div>
        )}

        {!isError && data && data.length === 0 && filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum prestador com essa busca</p>
            <p className="mt-1 text-[13px]">Mude o texto da busca para ver outros prestadores.</p>
            <Button type="button" size="sm" variant="outline" className="mt-3" onClick={handleLimparBusca}>
              Limpar busca
            </Button>
          </div>
        )}

        {!isError && data && data.length > 0 && (
          <PrestadoresTabela prestadores={data} onEditar={handleEditar} onRemover={handleRemover} />
        )}
      </CardContent>

      {editando !== undefined && (
        <PrestadorDialog obraId={obraId} prestador={editando} onClose={handleCloseEdicao} onSaved={handleEdicaoSaved} />
      )}
      {removendo && (
        <PrestadorRemoverDialog
          obraId={obraId}
          prestador={removendo}
          onClose={handleCloseRemocao}
          onDone={handleRemocaoDone}
        />
      )}
    </Card>
  );
};
