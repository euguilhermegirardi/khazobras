import type { Oportunidade, OportunidadeRequest, PipelineFiltros } from '@/interfaces/pipeline';
import { apiRequest } from '@/services/apiClient';

/** Query string só com o que foi preenchido: nunca `?busca=` nem `?etapa=` vazios. */
const toQuery = (filtros: PipelineFiltros): string => {
  const params = new URLSearchParams();
  if (filtros.busca) params.set('busca', filtros.busca);
  if (filtros.etapa) params.set('etapa', filtros.etapa);
  const query = params.toString();
  return query ? `?${query}` : '';
};

const itemPath = (id: string) => `/pipeline/${encodeURIComponent(id)}`;

/** Admin/Master. Array simples, mais recentes primeiro, sem paginação. `etapa` fora da lista = 400. */
export const listPipeline = (filtros: PipelineFiltros, signal?: AbortSignal): Promise<Oportunidade[]> =>
  apiRequest<Oportunidade[]>(`/pipeline${toQuery(filtros)}`, { signal });

/** 201 com a oportunidade; 400 por campo (PascalCase). */
export const createOportunidade = (body: OportunidadeRequest): Promise<Oportunidade> =>
  apiRequest<Oportunidade>('/pipeline', { method: 'POST', body: { ...body } });

/** Substituição completa (omitir valor ou probabilidade os zera). Também move de etapa. 200; 404; 400 por campo. */
export const updateOportunidade = (id: string, body: OportunidadeRequest): Promise<Oportunidade> =>
  apiRequest<Oportunidade>(itemPath(id), { method: 'PUT', body: { ...body } });

/** 204, exclusão definitiva; 404 se já não existe. */
export const deleteOportunidade = (id: string): Promise<void> => apiRequest<void>(itemPath(id), { method: 'DELETE' });
