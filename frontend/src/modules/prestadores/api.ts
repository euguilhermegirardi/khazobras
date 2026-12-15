import type { Prestador, PrestadorFiltros, PrestadorRequest } from '@/interfaces/prestadores';
import { apiRequest } from '@/services/apiClient';

/** Query string só com o que foi preenchido: nunca `?busca=` vazio. */
const toQuery = (filtros: PrestadorFiltros): string => {
  const params = new URLSearchParams();
  if (filtros.busca) params.set('busca', filtros.busca);
  const query = params.toString();
  return query ? `?${query}` : '';
};

const base = (obraId: string) => `/obras/${obraId}/prestadores`;

/** Admin/Master. Array simples ordenado por nome, sem paginação. 404 = obra inexistente; 403 = sem acesso. */
export const listPrestadores = (
  obraId: string,
  filtros: PrestadorFiltros,
  signal?: AbortSignal,
): Promise<Prestador[]> => apiRequest<Prestador[]>(`${base(obraId)}${toQuery(filtros)}`, { signal });

/** 201 com o prestador; 400 por campo; 404 se a obra não existe. */
export const createPrestador = (obraId: string, body: PrestadorRequest): Promise<Prestador> =>
  apiRequest<Prestador>(base(obraId), { method: 'POST', body: { ...body } });

/** Substituição completa. 200; 404 (removido ou de outra obra); 400 por campo. */
export const updatePrestador = (obraId: string, id: string, body: PrestadorRequest): Promise<Prestador> =>
  apiRequest<Prestador>(`${base(obraId)}/${id}`, { method: 'PUT', body: { ...body } });

/** 204, exclusão definitiva; 404 se já não existe. */
export const deletePrestador = (obraId: string, id: string): Promise<void> =>
  apiRequest<void>(`${base(obraId)}/${id}`, { method: 'DELETE' });
