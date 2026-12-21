import { apiRequest } from '@/services/apiClient';
import type { Obra, ObraRequest, ObraUpdateRequest } from '@/interfaces/obra';
import type { Paged } from '@/interfaces/paged';

/** Cliente recebe só as obras vinculadas a ele; admin/master recebem todas (paginado, `pageIndex` base 0). */
export const listObras = (pageIndex: number, pageSize: number, signal?: AbortSignal): Promise<Paged<Obra>> =>
  apiRequest<Paged<Obra>>(`/obras?pageIndex=${pageIndex}&pageSize=${pageSize}`, { signal });

/** Admin/Master. 201 com a obra (nasce `EmAndamento`); 400 por campo; 403 Client. */
export const createObra = (body: ObraRequest): Promise<Obra> =>
  apiRequest<Obra>('/obras', { method: 'POST', body: { ...body } });

/** Admin/Master. Substituição completa (`status` obrigatório em snake_case). 200; 404 obra inexistente; 400 por campo. */
export const updateObra = (id: string, body: ObraUpdateRequest): Promise<Obra> =>
  apiRequest<Obra>(`/obras/${encodeURIComponent(id)}`, { method: 'PUT', body: { ...body } });
