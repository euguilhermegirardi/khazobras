import type { Clima } from '@/interfaces/rdo';
import { CLIMA_ICON, CLIMA_LABEL } from '../constants';

interface RdoClimaProps {
  clima: Clima;
}

/** Clima com ícone e texto (nunca só o ícone). */
export const RdoClima = ({ clima }: RdoClimaProps) => {
  // Constants derivadas
  const Icone = CLIMA_ICON[clima];

  // Return
  return (
    <span className="inline-flex items-center gap-1">
      <Icone aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      {CLIMA_LABEL[clima]}
    </span>
  );
};
