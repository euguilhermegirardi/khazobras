import type { KpisResponse } from '@/interfaces/kpis';
import { apiRequest } from '@/services/apiClient';

/** Admin/Master. 404 se a obra não existe; Client recebe 403. Traz custo real e valor agregado (nunca ao cliente). */
export const getKpis = (obraId: string, signal?: AbortSignal): Promise<KpisResponse> =>
  apiRequest<KpisResponse>(`/obras/${encodeURIComponent(obraId)}/kpis`, { signal });
