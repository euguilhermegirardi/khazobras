import type { Paged } from '@/interfaces/paged';
import type { Rdo, RdoFiltros, RdoRequest, RdoResumo } from '@/interfaces/rdo';
import { apiRequest } from '@/services/apiClient';

const base = (obraId: string) => `/obras/${encodeURIComponent(obraId)}/rdo`;
const item = (obraId: string, id: string) => `${base(obraId)}/${encodeURIComponent(id)}`;

/** Query string só com o que foi preenchido: nenhum parâmetro vazio (`?dataInicio=`). */
const toQuery = (filtros: RdoFiltros, pageIndex: number, pageSize: number): string => {
  const params = new URLSearchParams();
  params.set('pageIndex', String(pageIndex));
  params.set('pageSize', String(pageSize));
  if (filtros.dataInicio) params.set('dataInicio', filtros.dataInicio);
  if (filtros.dataFim) params.set('dataFim', filtros.dataFim);
  return `?${params.toString()}`;
};

/** Admin/Master (Client = 403). Data mais nova primeiro; 400 por campo (`dataInicio`, `dataFim`); 404 = obra inexistente. */
export const listRdo = (
  obraId: string,
  filtros: RdoFiltros,
  pageIndex: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<Paged<RdoResumo>> =>
  apiRequest<Paged<RdoResumo>>(`${base(obraId)}${toQuery(filtros, pageIndex, pageSize)}`, { signal });

/** Detalhe completo (equipe, textos inteiros, autor). 404 = RDO removido ou de outra obra. */
export const getRdo = (obraId: string, id: string, signal?: AbortSignal): Promise<Rdo> =>
  apiRequest<Rdo>(item(obraId, id), { signal });

/** 201 com o detalhe; 400 por campo (`Equipe[0].Funcao`...); 409 se já existe RDO da obra nessa data. */
export const createRdo = (obraId: string, body: RdoRequest): Promise<Rdo> =>
  apiRequest<Rdo>(base(obraId), { method: 'POST', body: { ...body } });

/** Substituição completa. 200 com o detalhe; 404; 400 por campo; 409 se a data é a de outro RDO. */
export const updateRdo = (obraId: string, id: string, body: RdoRequest): Promise<Rdo> =>
  apiRequest<Rdo>(item(obraId, id), { method: 'PUT', body: { ...body } });

/** 204, exclusão definitiva (libera a data); 404 se já não existe. */
export const deleteRdo = (obraId: string, id: string): Promise<void> =>
  apiRequest<void>(item(obraId, id), { method: 'DELETE' });
