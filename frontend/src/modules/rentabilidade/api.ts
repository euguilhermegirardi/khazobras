import type { RentabilidadeResponse } from '@/interfaces/rentabilidade';
import { apiRequest } from '@/services/apiClient';

/** Admin/Master. 404 se a obra não existe; Client recebe 403. Traz receita, custo real e margem (nunca ao cliente). */
export const getRentabilidade = (obraId: string, signal?: AbortSignal): Promise<RentabilidadeResponse> =>
  apiRequest<RentabilidadeResponse>(`/obras/${encodeURIComponent(obraId)}/rentabilidade`, { signal });
