import { Info, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AVISO_FORMULAS, AVISO_TRUNCADO } from '../constants';

interface RentabilidadeAvisosProps {
  formulasProvisorias: boolean;
  /** Texto do backend; se nulo/vazio, usa a reserva local. */
  rotuloFormulas: string | null;
  avisos: string[];
  truncado: boolean;
}

/** Faixas acima dos KPIs: rótulo das fórmulas (info) e avisos do backend (atenção). */
export const RentabilidadeAvisos = ({
  formulasProvisorias,
  rotuloFormulas,
  avisos,
  truncado,
}: RentabilidadeAvisosProps) => {
  // Constants derivadas
  const rotulo = rotuloFormulas?.trim() ?? '';
  const mostrarRotulo = formulasProvisorias || rotulo !== '';
  const linhas = truncado && avisos.length === 0 ? [AVISO_TRUNCADO] : avisos;

  // Return
  return (
    <>
      {mostrarRotulo && (
        <Alert variant="info" role="status">
          <Info aria-hidden />
          <AlertDescription>{rotulo !== '' ? rotulo : AVISO_FORMULAS}</AlertDescription>
        </Alert>
      )}
      {linhas.length > 0 && (
        <Alert variant="warning" role="status">
          <TriangleAlert aria-hidden />
          <AlertDescription>
            {linhas.length === 1 ? (
              linhas[0]
            ) : (
              <ul className="list-disc pl-4">
                {linhas.map((aviso) => (
                  <li key={aviso}>{aviso}</li>
                ))}
              </ul>
            )}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
};
