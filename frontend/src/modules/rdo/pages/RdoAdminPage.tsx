import { CircleCheck, Plus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { PageSection } from '@/components/PageSection';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { RdoResumo } from '@/interfaces/rdo';
import { RdoCard } from '../components/RdoCard';
import { RdoDetalheDialog } from '../components/RdoDetalheDialog';
import { RdoDialog } from '../components/RdoDialog';
import { RemoverRdoDialog } from '../components/RemoverRdoDialog';

const TITULO = 'RDO — diário de obra';
const DESCRICAO = 'Registro diário da obra: clima, equipe presente, serviços e ocorrências. Só para a equipe.';

/**
 * RDO (SPEC §6 item 6), por obra, Admin e Master. Um registro por dia; o cliente não vê (sem rota nem DTO de cliente).
 */
export const RdoAdminPage = () => {
  // Estados
  // `undefined` = diálogo fechado; `null` = novo RDO; uma linha = edição.
  const [editando, setEditando] = useState<RdoResumo | null | undefined>(undefined);
  const [vendo, setVendo] = useState<RdoResumo | null>(null);
  const [removendo, setRemovendo] = useState<RdoResumo | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Hooks
  const { obraId = '' } = useParams();

  // Functions
  const handleNovo = () => {
    setFeedback(null);
    setEditando(null);
  };

  const handleEditar = (rdo: RdoResumo) => {
    setFeedback(null);
    setEditando(rdo);
  };

  const handleVer = (rdo: RdoResumo) => setVendo(rdo);

  const handleRemover = (rdo: RdoResumo) => {
    setFeedback(null);
    setRemovendo(rdo);
  };

  const handleCloseEdicao = () => setEditando(undefined);
  const handleCloseDetalhe = () => setVendo(null);
  const handleCloseRemocao = () => setRemovendo(null);

  const handleEdicaoSaved = (mensagem: string) => {
    setEditando(undefined);
    setFeedback(mensagem);
  };

  const handleRemocaoDone = (mensagem: string) => {
    setRemovendo(null);
    setFeedback(mensagem);
  };

  // Return
  return (
    <PageSection
      title={TITULO}
      description={DESCRICAO}
      actions={
        <Button type="button" size="sm" onClick={handleNovo}>
          <Plus aria-hidden />
          Novo RDO
        </Button>
      }
    >
      <div className="flex flex-col gap-3.5">
        {feedback && (
          <Alert variant="success" role="status">
            <CircleCheck aria-hidden />
            <AlertDescription>{feedback}</AlertDescription>
          </Alert>
        )}
        <RdoCard obraId={obraId} onVer={handleVer} onEditar={handleEditar} onRemover={handleRemover} />
      </div>

      {editando !== undefined && (
        <RdoDialog obraId={obraId} rdo={editando} onClose={handleCloseEdicao} onSaved={handleEdicaoSaved} />
      )}
      {vendo && <RdoDetalheDialog obraId={obraId} rdo={vendo} onClose={handleCloseDetalhe} />}
      {removendo && (
        <RemoverRdoDialog obraId={obraId} rdo={removendo} onClose={handleCloseRemocao} onDone={handleRemocaoDone} />
      )}
    </PageSection>
  );
};
