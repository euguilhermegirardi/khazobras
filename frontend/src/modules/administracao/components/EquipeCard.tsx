import { CircleCheck, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/ErrorState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { EquipeMembro } from '@/interfaces/administracao';
import { useEquipe } from '../hooks';
import { EquipeDialog } from './EquipeDialog';
import { EquipeRemoverDialog } from './EquipeRemoverDialog';
import { EquipeTabela } from './EquipeTabela';

const MENSAGEM_ERRO = 'Não foi possível carregar a equipe.';

/** Equipe / colaboradores fixos: lista, adicionar, editar e remover (com confirmação). */
export const EquipeCard = () => {
  // Estados
  // `undefined` = diálogo fechado; `null` = novo colaborador; um colaborador = edição.
  const [editando, setEditando] = useState<EquipeMembro | null | undefined>(undefined);
  const [removendo, setRemovendo] = useState<EquipeMembro | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Hooks
  const { data, isPending, isError, error, refetch } = useEquipe();

  // Functions
  const handleRetry = () => void refetch();

  const handleAdicionar = () => {
    setFeedback(null);
    setEditando(null);
  };

  const handleEditar = (membro: EquipeMembro) => {
    setFeedback(null);
    setEditando(membro);
  };

  const handleRemover = (membro: EquipeMembro) => {
    setFeedback(null);
    setRemovendo(membro);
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
          <Users aria-hidden />
          Equipe / colaboradores fixos
        </CardTitle>
        {!isPending && !isError && (
          <CardAction>
            <Button type="button" size="sm" onClick={handleAdicionar}>
              <Plus aria-hidden />
              Adicionar colaborador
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

        {isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando equipe…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        )}

        {isError && <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />}

        {data && data.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum colaborador cadastrado</p>
            <p className="mt-1 text-[13px]">Use “Adicionar colaborador” para cadastrar o primeiro.</p>
          </div>
        )}

        {data && data.length > 0 && <EquipeTabela equipe={data} onEditar={handleEditar} onRemover={handleRemover} />}
      </CardContent>

      {editando !== undefined && (
        <EquipeDialog membro={editando} onClose={handleCloseEdicao} onSaved={handleEdicaoSaved} />
      )}
      {removendo && <EquipeRemoverDialog membro={removendo} onClose={handleCloseRemocao} onDone={handleRemocaoDone} />}
    </Card>
  );
};
