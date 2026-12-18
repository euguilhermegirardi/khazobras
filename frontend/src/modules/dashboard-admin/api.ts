import type { ComparativoFiltros, ComparativoResponse, DashboardAdminResponse } from '@/interfaces/dashboardAdmin';
import { apiRequest } from '@/services/apiClient';

/** Admin/Master. 404 se a obra não existe; Client recebe 403. Traz custo real, margem, SPI e CPI. */
export const getDashboardAdmin = (obraId: string, signal?: AbortSignal): Promise<DashboardAdminResponse> =>
  apiRequest<DashboardAdminResponse>(`/obras/${encodeURIComponent(obraId)}/dashboard-admin`, { signal });

/** Query string só com o que foi preenchido: nunca `?busca=` nem `?status=` vazios. */
const toQuery = (filtros: ComparativoFiltros): string => {
  const params = new URLSearchParams();
  if (filtros.status) params.set('status', filtros.status);
  if (filtros.busca) params.set('busca', filtros.busca);
  const query = params.toString();
  return query ? `?${query}` : '';
};

/** Admin/Master. Até 200 obras por nome (`truncado`); `status` ou `busca` inválidos = 400. */
export const getComparativo = (filtros: ComparativoFiltros, signal?: AbortSignal): Promise<ComparativoResponse> =>
  apiRequest<ComparativoResponse>(`/dashboard/comparativo${toQuery(filtros)}`, { signal });
