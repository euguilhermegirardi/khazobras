import { useQuery } from '@tanstack/react-query';
import type { Obra } from '@/interfaces/obra';
import type { Paged } from '@/interfaces/paged';
import { apiRequest } from '@/services/apiClient';

/** Tamanho da página do seletor (o admin/master recebe todas as obras, paginadas). */
export const OBRAS_SELETOR_LIMITE = 100;

export const obrasSeletorKey = ['obras', 'seletor'] as const;

/** Obras para um seletor (ex.: vincular usuário a obra). Só a primeira página, até `OBRAS_SELETOR_LIMITE`. */
export const useObrasParaSeletor = (enabled = true) =>
  useQuery({
    queryKey: obrasSeletorKey,
    queryFn: ({ signal }) => apiRequest<Paged<Obra>>(`/obras?pageIndex=0&pageSize=${OBRAS_SELETOR_LIMITE}`, { signal }),
    enabled,
  });
