import { useQuery } from '@tanstack/react-query';
import { getCurvaS, listEtapasCronograma } from './api';

export const useCronograma = (obraId: string) =>
  useQuery({
    queryKey: ['obra', obraId, 'cronograma'] as const,
    queryFn: ({ signal }) => listEtapasCronograma(obraId, signal),
  });

/** Curva S (só admin): montar o hook só dentro de componente que o cliente nunca renderiza. */
export const useCurvaS = (obraId: string) =>
  useQuery({
    queryKey: ['obra', obraId, 'curva-s'] as const,
    queryFn: ({ signal }) => getCurvaS(obraId, signal),
  });
