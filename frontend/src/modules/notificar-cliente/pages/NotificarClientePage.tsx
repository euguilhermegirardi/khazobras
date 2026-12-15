import { BellRing } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { PageSection } from '@/components/PageSection';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/auth/useAuth';
import { MASTER_ROLES } from '@/auth/roles';
import { DestinatariosCard } from '../components/DestinatariosCard';
import { ModulosCheckboxes } from '../components/ModulosCheckboxes';
import { NotificarConfirmDialog } from '../components/NotificarConfirmDialog';
import { descreverClientes, MODULOS_NOTIFICAVEIS } from '../constants';
import { useDestinatarios } from '../hooks';

const TITULO = 'Notificar cliente';
const DESCRICAO = 'Marque os módulos que você atualizou. O aviso aparece no sino do topo do site do cliente.';

export const NotificarClientePage = () => {
  // Estados
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [confirmando, setConfirmando] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Hooks
  const { obraId = '' } = useParams();
  const { session } = useAuth();
  const destinatarios = useDestinatarios(obraId);

  // Constants derivadas
  const podeVincular = session ? MASTER_ROLES.includes(session.role) : false;
  const total = destinatarios.data?.length ?? 0;
  const podeEnviar = total > 0 && selecionados.length > 0;

  // Functions
  const handleRetry = () => void destinatarios.refetch();

  const handleToggle = (chave: string, marcado: boolean) => {
    setFeedback(null);
    setSelecionados((atual) => (marcado ? [...new Set([...atual, chave])] : atual.filter((c) => c !== chave)));
  };

  const handleMarcarTodos = () => {
    setFeedback(null);
    setSelecionados(MODULOS_NOTIFICAVEIS.map(({ chave }) => chave));
  };

  const handleLimpar = () => setSelecionados([]);

  const handleAbrir = () => {
    setFeedback(null);
    setConfirmando(true);
  };

  const handleCloseConfirm = () => setConfirmando(false);

  const handleDone = (enviadas: number) => {
    setConfirmando(false);
    setSelecionados([]);
    setFeedback(`Aviso enviado a ${descreverClientes(enviadas)}.`);
  };

  // Return
  return (
    <PageSection title={TITULO} description={DESCRICAO}>
      <div className="flex flex-col gap-3.5">
        {feedback && (
          <Alert variant="success" role="status">
            <AlertDescription>{feedback}</AlertDescription>
          </Alert>
        )}

        <DestinatariosCard
          destinatarios={destinatarios.data}
          isPending={destinatarios.isPending}
          isError={destinatarios.isError}
          error={destinatarios.error}
          onRetry={handleRetry}
          podeVincular={podeVincular}
        />

        <Card>
          <CardHeader>
            <CardTitle>O que foi atualizado</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ModulosCheckboxes selecionados={selecionados} onToggle={handleToggle} />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleMarcarTodos}>
                  Marcar todos
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleLimpar}
                  disabled={selecionados.length === 0}
                >
                  Limpar
                </Button>
              </div>
              <Button type="button" size="sm" onClick={handleAbrir} disabled={!podeEnviar}>
                <BellRing aria-hidden />
                Notificar cliente
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {confirmando && (
        <NotificarConfirmDialog
          obraId={obraId}
          totalClientes={total}
          modulos={selecionados}
          onClose={handleCloseConfirm}
          onDone={handleDone}
        />
      )}
    </PageSection>
  );
};
