import { Info, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AVISO_FORMULAS_CURVA, AVISO_SEM_DATAS_CURVA, AVISO_TRUNCADO } from '../constants';

interface CurvaSAvisosProps {
  formulasProvisorias: boolean;
  /** Texto do backend; se nulo/vazio, usa o texto local. */
  rotuloFormulas: string | null;
  etapasSemDatas: number;
  avisos: string[];
  truncado: boolean;
}

/** Faixas acima dos KPIs: estimativa do real (info) e atenção (avisos, etapas sem datas, série cortada). */
export const CurvaSAvisos = ({
  formulasProvisorias,
  rotuloFormulas,
  etapasSemDatas,
  avisos,
  truncado,
}: CurvaSAvisosProps) => {
  // Constants derivadas
  const textos = [...avisos];
  if (textos.length === 0 && etapasSemDatas > 0) textos.push(AVISO_SEM_DATAS_CURVA);
  if (textos.length === 0 && truncado) textos.push(AVISO_TRUNCADO);
  const contagem =
    etapasSemDatas > 0 ? ` (${etapasSemDatas} ${etapasSemDatas === 1 ? 'etapa' : 'etapas'} sem datas)` : '';

  // Return
  return (
    <>
      {formulasProvisorias && (
        <Alert variant="info" role="status">
          <Info aria-hidden />
          <AlertDescription>{rotuloFormulas?.trim() ? rotuloFormulas : AVISO_FORMULAS_CURVA}</AlertDescription>
        </Alert>
      )}
      {textos.length > 0 && (
        <Alert variant="warning" role="status">
          <TriangleAlert aria-hidden />
          <AlertDescription>
            {textos.join(' ')}
            {contagem}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
};
