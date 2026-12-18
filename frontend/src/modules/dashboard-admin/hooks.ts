import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ComparativoFiltros } from '@/interfaces/dashboardAdmin';
import { getComparativo, getDashboardAdmin } from './api';

/** Chave `['obra', id, 'dashboard-admin']`: quem muda medição/etapa/lançamento pode invalidar por esse prefixo. */
export const useDashboardAdmin = (obraId: string) =>
  useQuery({
    queryKey: ['obra', obraId, 'dashboard-admin'] as const,
    queryFn: ({ signal }) => getDashboardAdmin(obraId, signal),
  });

/** Comparativo com status e busca no servidor. Mantém a tabela anterior na tela enquanto a nova carrega. */
export const useComparativo = (filtros: ComparativoFiltros) =>
  useQuery({
    queryKey: ['dashboard', 'comparativo', filtros] as const,
    queryFn: ({ signal }) => getComparativo(filtros, signal),
    placeholderData: keepPreviousData,
  });
