import { apiRequest } from '@/services/apiClient';
import type { CurvaSResponse } from '@/interfaces/curvaS';
import type { EtapaCronograma } from '@/interfaces/etapa';

/** Só Admin/Master (o backend responde 403 ao cliente). A visão do cliente nunca chama. */
export const getCurvaS = (obraId: string, signal?: AbortSignal): Promise<CurvaSResponse> =>
  apiRequest<CurvaSResponse>(`/obras/${obraId}/curva-s`, { signal });

/** Array puro, ordenado por `ordem` (o backend não pagina). */
export const listEtapasCronograma = (obraId: string, signal?: AbortSignal): Promise<EtapaCronograma[]> =>
  apiRequest<EtapaCronograma[]>(`/obras/${obraId}/etapas`, { signal });
