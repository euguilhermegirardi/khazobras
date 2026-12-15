import { CircleCheck, Plus, Truck } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/ErrorState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useValorComAtraso } from '@/hooks/useValorComAtraso';
import type { Fornecedor, FornecedorFiltros, FornecedorSituacaoFiltro } from '@/interfaces/fornecedores';
import { BUSCA_DEBOUNCE_MS, CATEGORIA_TODAS } from '../constants';
import { useFornecedores, useResumoFornecedores } from '../hooks';
import { FornecedorDialog } from './FornecedorDialog';
import { FornecedorRemoverDialog } from './FornecedorRemoverDialog';
import { FornecedoresFiltros } from './FornecedoresFiltros';
import { FornecedoresTabela } from './FornecedoresTabela';

const MENSAGEM_ERRO = 'Não foi possível carregar os fornecedores.';

/** `todos` não manda `ativo`: a API trata `ativo=` vazio como omitido, mas nunca enviamos o parâmetro vazio. */
const SITUACAO_PARA_ATIVO: Record<FornecedorSituacaoFiltro, boolean | undefined> = {
  todos: undefined,
  ativos: true,
  inativos: false,
};

/** Cadastro de fornecedores: filtros, lista, adicionar, editar e remover (com confirmação). */
export const FornecedoresCard = () => {
  // Estados
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<FornecedorSituacaoFiltro>('todos');
  const [categoria, setCategoria] = useState(CATEGORIA_TODAS);
  // `undefined` = diálogo fechado; `null` = novo fornecedor; um fornecedor = edição.
  const [editando, setEditando] = useState<Fornecedor | null | undefined>(undefined);
  const [removendo, setRemovendo] = useState<Fornecedor | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Hooks
  const buscaAplicada = useValorComAtraso(busca.trim(), BUSCA_DEBOUNCE_MS);
  const filtros: FornecedorFiltros = {
    ...(buscaAplicada !== '' && { busca: buscaAplicada }),
    ...(SITUACAO_PARA_ATIVO[situacao] !== undefined && { ativo: SITUACAO_PARA_ATIVO[situacao] }),
    ...(categoria !== CATEGORIA_TODAS && { categoria }),
  };
  const { data, isPending, isError, error, refetch } = useFornecedores(filtros);
  const resumo = useResumoFornecedores();

  // Constants derivadas
  const filtrando = Object.keys(filtros).length > 0;
  const categorias = resumo.data?.categorias ?? [];

  // Functions
  const handleRetry = () => void refetch();

  const handleLimparFiltros = () => {
    setBusca('');
    setSituacao('todos');
    setCategoria(CATEGORIA_TODAS);
  };

  const handleAdicionar = () => {
    setFeedback(null);
    setEditando(null);
  };

  const handleEditar = (fornecedor: Fornecedor) => {
    setFeedback(null);
    setEditando(fornecedor);
  };

  const handleRemover = (fornecedor: Fornecedor) => {
    setFeedback(null);
    setRemovendo(fornecedor);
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
          <Truck aria-hidden />
          Cadastro de fornecedores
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

        <FornecedoresFiltros
          busca={busca}
          situacao={situacao}
          categoria={categoria}
          categorias={categorias}
          onBuscaChange={setBusca}
          onSituacaoChange={setSituacao}
          onCategoriaChange={setCategoria}
        />

        {isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando fornecedores…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        )}

        {isError && <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />}

        {!isError && data && data.length === 0 && !filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum fornecedor cadastrado</p>
            <p className="mt-1 text-[13px]">Cadastre o primeiro para ter nome, contato e CNPJ/CPF num só lugar.</p>
            <Button type="button" size="sm" className="mt-3" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar fornecedor
            </Button>
          </div>
        )}

        {!isError && data && data.length === 0 && filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum fornecedor com esses filtros</p>
            <p className="mt-1 text-[13px]">Mude a busca ou os filtros para ver outros fornecedores.</p>
            <Button type="button" size="sm" variant="outline" className="mt-3" onClick={handleLimparFiltros}>
              Limpar filtros
            </Button>
          </div>
        )}

        {!isError && data && data.length > 0 && (
          <FornecedoresTabela fornecedores={data} onEditar={handleEditar} onRemover={handleRemover} />
        )}
      </CardContent>

      {editando !== undefined && (
        <FornecedorDialog
          fornecedor={editando}
          categorias={categorias}
          onClose={handleCloseEdicao}
          onSaved={handleEdicaoSaved}
        />
      )}
      {removendo && (
        <FornecedorRemoverDialog fornecedor={removendo} onClose={handleCloseRemocao} onDone={handleRemocaoDone} />
      )}
    </Card>
  );
};
