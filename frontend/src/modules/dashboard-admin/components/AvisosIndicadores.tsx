import { Info, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AVISO_FORMULAS, AVISO_SEM_DATAS } from '../constants';

interface AvisosIndicadoresProps {
  formulasProvisorias: boolean;
  /** Texto do backend para as fórmulas provisórias; se nulo/vazio, usa o texto padrão. */
  rotuloFormulas?: string | null;
  /** Etapas fora do avanço planejado por falta de datas (só o dashboard da obra). */
  etapasSemDatas?: number;
  /** Textos de aviso vindos do backend; se vazio, usa o texto padrão de etapas sem datas. */
  avisos?: string[];
}

/** Faixas discretas acima dos KPIs: fórmulas provisórias (info) e etapas sem datas (atenção). */
export const AvisosIndicadores = ({
  formulasProvisorias,
  rotuloFormulas = null,
  etapasSemDatas = 0,
  avisos = [],
}: AvisosIndicadoresProps) => (
  <>
    {formulasProvisorias && (
      <Alert variant="info" role="status">
        <Info aria-hidden />
        <AlertDescription>{rotuloFormulas?.trim() ? rotuloFormulas : AVISO_FORMULAS}</AlertDescription>
      </Alert>
    )}
    {etapasSemDatas > 0 && (
      <Alert variant="warning" role="status">
        <TriangleAlert aria-hidden />
        <AlertDescription>
          {avisos.length > 0 ? avisos.join(' ') : AVISO_SEM_DATAS} ({etapasSemDatas}{' '}
          {etapasSemDatas === 1 ? 'etapa' : 'etapas'} sem datas)
        </AlertDescription>
      </Alert>
    )}
  </>
);
