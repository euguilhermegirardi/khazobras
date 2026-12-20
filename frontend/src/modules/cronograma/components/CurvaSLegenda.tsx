import { COR_HOJE, COR_PLANEJADO, COR_REAL, NOME_PLANEJADO, NOME_REAL, TRACEJADO_REAL } from '../constants';

interface CurvaSLegendaProps {
  /** Só mostra "Hoje" quando a linha existe no gráfico. */
  comHoje: boolean;
}

/** Legenda à mão com as mesmas constantes do gráfico: linha cheia (planejado), tracejada (real) e vertical (hoje). */
export const CurvaSLegenda = ({ comHoje }: CurvaSLegendaProps) => (
  <ul aria-label="Legenda do gráfico" className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
    <li className="flex items-center gap-1.5">
      <svg aria-hidden width="20" height="4" className="shrink-0">
        <line x1="0" y1="2" x2="20" y2="2" stroke={COR_PLANEJADO} strokeWidth="2" />
      </svg>
      {NOME_PLANEJADO}
    </li>
    <li className="flex items-center gap-1.5">
      <svg aria-hidden width="20" height="4" className="shrink-0">
        <line x1="0" y1="2" x2="20" y2="2" stroke={COR_REAL} strokeWidth="2" strokeDasharray={TRACEJADO_REAL} />
      </svg>
      {NOME_REAL}
    </li>
    {comHoje && (
      <li className="flex items-center gap-1.5">
        <svg aria-hidden width="4" height="12" className="shrink-0">
          <line x1="2" y1="0" x2="2" y2="12" stroke={COR_HOJE} strokeWidth="2" />
        </svg>
        Hoje
      </li>
    )}
  </ul>
);
