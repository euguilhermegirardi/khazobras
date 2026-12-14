import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/ErrorState';
import { PageSection } from '@/components/PageSection';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { Usuario } from '@/interfaces/usuario';
import { UsuarioAtivoDialog } from '../components/UsuarioAtivoDialog';
import { UsuarioNovoDialog } from '../components/UsuarioNovoDialog';
import { UsuarioObrasDialog } from '../components/UsuarioObrasDialog';
import { UsuariosTabela } from '../components/UsuariosTabela';
import { useUsuarios } from '../hooks';

const TITULO = 'Gestão de usuários';
const DESCRICAO = 'Crie acessos, ative ou desative usuários e vincule os clientes às obras deles.';
const MENSAGEM_ERRO = 'Não foi possível carregar os usuários.';

export const UsuariosAdminPage = () => {
  // Estados
  const [criando, setCriando] = useState(false);
  const [alterando, setAlterando] = useState<Usuario | null>(null);
  const [obrasDe, setObrasDe] = useState<Usuario | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Hooks
  const { data, isPending, isError, error, refetch } = useUsuarios();

  // Functions
  const handleRetry = () => void refetch();

  const handleNovo = () => {
    setFeedback(null);
    setCriando(true);
  };

  const handleCloseNovo = () => setCriando(false);

  const handleNovoSaved = (mensagem: string) => {
    setCriando(false);
    setFeedback(mensagem);
  };

  const handleAlterarAtivo = (usuario: Usuario) => {
    setFeedback(null);
    setAlterando(usuario);
  };

  const handleCloseAtivo = () => setAlterando(null);

  const handleAtivoDone = (mensagem: string) => {
    setAlterando(null);
    setFeedback(mensagem);
  };

  const handleObras = (usuario: Usuario) => {
    setFeedback(null);
    setObrasDe(usuario);
  };

  const handleCloseObras = () => setObrasDe(null);

  // Retornos breves
  if (isPending) {
    return (
      <PageSection title={TITULO} description={DESCRICAO}>
        <div role="status" className="flex flex-col gap-3.5">
          <span className="sr-only">Carregando usuários…</span>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </PageSection>
    );
  }

  if (isError) {
    return (
      <PageSection title={TITULO} description={DESCRICAO}>
        <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />
      </PageSection>
    );
  }

  // Return
  return (
    <PageSection
      title={TITULO}
      description={DESCRICAO}
      actions={
        <Button type="button" size="sm" onClick={handleNovo}>
          <UserPlus aria-hidden />
          Novo usuário
        </Button>
      }
    >
      <div className="flex flex-col gap-3.5">
        {feedback && (
          <Alert variant="success" role="status">
            <AlertDescription>{feedback}</AlertDescription>
          </Alert>
        )}

        {data.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum usuário cadastrado</p>
            <p className="mt-1 text-[13px]">Use “Novo usuário” para criar o primeiro acesso.</p>
          </div>
        ) : (
          <Card>
            <CardContent>
              <UsuariosTabela usuarios={data} onObras={handleObras} onAlterarAtivo={handleAlterarAtivo} />
            </CardContent>
          </Card>
        )}
      </div>

      {criando && <UsuarioNovoDialog onClose={handleCloseNovo} onSaved={handleNovoSaved} />}
      {alterando && <UsuarioAtivoDialog usuario={alterando} onClose={handleCloseAtivo} onDone={handleAtivoDone} />}
      {obrasDe && <UsuarioObrasDialog usuario={obrasDe} onClose={handleCloseObras} />}
    </PageSection>
  );
};
