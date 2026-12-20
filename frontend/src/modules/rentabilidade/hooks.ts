import { useQuery } from '@tanstack/react-query';
import { getRentabilidade } from './api';

/** Chave `['obra', id, 'rentabilidade']`: quem muda medição/lançamento pode invalidar por esse prefixo. */
export const useRentabilidade = (obraId: string) =>
  useQuery({
    queryKey: ['obra', obraId, 'rentabilidade'] as const,
    queryFn: ({ signal }) => getRentabilidade(obraId, signal),
  });
