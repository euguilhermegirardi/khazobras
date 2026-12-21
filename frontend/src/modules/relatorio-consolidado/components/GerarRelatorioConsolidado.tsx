import { useState } from 'react';
import { FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ROTULO_BOTAO } from '../constants';
import { GerarRelatorioDialog } from './GerarRelatorioDialog';

interface GerarRelatorioConsolidadoProps {
  obraId: string;
}

/**
 * Botão da visão admin da obra (SPEC §7, PDF consolidado final). Só Admin/Master: quem monta é a rota admin, o cliente
 * nunca recebe este componente. O backend decide de novo (Client = 403).
 */
export const GerarRelatorioConsolidado = ({ obraId }: GerarRelatorioConsolidadoProps) => {
  // Estados
  const [aberto, setAberto] = useState(false);

  // Return
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setAberto(true)}>
        <FileText aria-hidden />
        {ROTULO_BOTAO}
      </Button>
      {aberto && <GerarRelatorioDialog obraId={obraId} onClose={() => setAberto(false)} />}
    </>
  );
};
