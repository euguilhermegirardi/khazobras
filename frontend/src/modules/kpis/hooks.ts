import { useQuery } from '@tanstack/react-query';
import { getKpis } from './api';

/** Chave `['obra', id, 'kpis']`: quem muda etapa/lançamento pode invalidar por esse prefixo. */
export const useKpis = (obraId: string) =>
  useQuery({
    queryKey: ['obra', obraId, 'kpis'] as const,
    queryFn: ({ signal }) => getKpis(obraId, signal),
  });
