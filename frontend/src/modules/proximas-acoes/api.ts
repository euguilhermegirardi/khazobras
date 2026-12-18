import type { ProximaAcao, ProximaAcaoRequest, ProximasAcoesFiltros } from '@/interfaces/proximasAcoes';
import { apiRequest } from '@/services/apiClient';

/** Query string só com o que foi preenchido: nunca `?busca=` nem `?status=` vazios. */
const toQuery = (filtros: ProximasAcoesFiltros): string => {
  const params = new URLSearchParams();
  if (filtros.busca) params.set('busca', filtros.busca);
  if (filtros.status) params.set('status', filtros.status);
  const query = params.toString();
  return query ? `?${query}` : '';
};

const base = (obraId: string) => `/obras/${encodeURIComponent(obraId)}/proximas-acoes`;

const itemPath = (obraId: string, id: string) => `${base(obraId)}/${encodeURIComponent(id)}`;

/** Admin/Master. Array simples (teto de 500), sem paginação. 404 = obra inexistente; 403 = sem acesso; `status` inválido = 400. */
export const listProximasAcoes = (
  obraId: string,
  filtros: ProximasAcoesFiltros,
  signal?: AbortSignal,
): Promise<ProximaAcao[]> => apiRequest<ProximaAcao[]>(`${base(obraId)}${toQuery(filtros)}`, { signal });

/** 201 com a ação; 400 por campo; 404 se a obra não existe. */
export const createProximaAcao = (obraId: string, body: ProximaAcaoRequest): Promise<ProximaAcao> =>
  apiRequest<ProximaAcao>(base(obraId), { method: 'POST', body: { ...body } });

/** Substituição completa (também troca o status). 200; 404 (removida ou de outra obra); 400 por campo. */
export const updateProximaAcao = (obraId: string, id: string, body: ProximaAcaoRequest): Promise<ProximaAcao> =>
  apiRequest<ProximaAcao>(itemPath(obraId, id), { method: 'PUT', body: { ...body } });

/** 204, exclusão definitiva; 404 se já não existe. */
export const deleteProximaAcao = (obraId: string, id: string): Promise<void> =>
  apiRequest<void>(itemPath(obraId, id), { method: 'DELETE' });
