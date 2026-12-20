import { CircleCheck, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { Obra } from '@/interfaces/obra';
import { ObraDialog } from '../components/ObraDialog';
import { ObraHubPage } from './ObraHubPage';

interface ObraHubAdminPageProps {
  /** Monta o destino da obra escolhida. */
  obraPath: (obraId: string) => string;
  title: string;
  description?: string;
  emptyMessage: string;
}

/**
 * Hub do Admin/Master: o mesmo `ObraHubPage` do cliente mais "Nova obra" e "Editar" em cada card (diálogo com o
 * formulário). Fica separado para a visão do cliente não carregar nenhum código de escrita (CLAUDE.md, regra 6).
 */
export const ObraHubAdminPage = ({ obraPath, title, description, emptyMessage }: ObraHubAdminPageProps) => {
  // Estados
  const [pageIndex, setPageIndex] = useState(0);
  // `undefined` = diálogo fechado; `null` = nova obra; uma obra = edição.
  const [editando, setEditando] = useState<Obra | null | undefined>(undefined);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Functions
  const handleNova = () => {
    setFeedback(null);
    setEditando(null);
  };

  const handleEditar = (obra: Obra) => {
    setFeedback(null);
    setEditando(obra);
  };

  const handleClose = () => setEditando(undefined);

  const handleSaved = (mensagem: string) => {
    // A lista vem da mais nova para a mais antiga: depois de criar, a obra nova está na primeira página.
    if (editando === null) setPageIndex(0);
    setEditando(undefined);
    setFeedback(mensagem);
  };

  // Return
  return (
    <>
      <ObraHubPage
        obraPath={obraPath}
        title={title}
        description={description}
        emptyMessage={emptyMessage}
        pageIndex={pageIndex}
        onPageChange={setPageIndex}
        actions={
          <Button type="button" size="sm" onClick={handleNova}>
            <Plus aria-hidden />
            Nova obra
          </Button>
        }
        notice={
          feedback && (
            <Alert variant="success" role="status">
              <CircleCheck aria-hidden />
              <AlertDescription>{feedback}</AlertDescription>
            </Alert>
          )
        }
        renderCardActions={(obra) => (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Editar ${obra.nome}`}
            onClick={() => handleEditar(obra)}
          >
            <Pencil aria-hidden />
            Editar
          </Button>
        )}
      />
      {editando !== undefined && <ObraDialog obra={editando} onClose={handleClose} onSaved={handleSaved} />}
    </>
  );
};
