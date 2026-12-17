import type { AuditoriaFiltros, OpcoesAuditoria, RegistroAuditoria } from '@/interfaces/auditoria';
import type { Paged } from '@/interfaces/paged';
import { apiRequest } from '@/services/apiClient';

/** Query string só com o que foi preenchido: nenhum parâmetro vazio (`?busca=`, `?acao=`...). */
const toQuery = (filtros: AuditoriaFiltros, pageIndex: number, pageSize: number): string => {
  const params = new URLSearchParams();
  params.set('pageIndex', String(pageIndex));
  params.set('pageSize', String(pageSize));
  if (filtros.busca) params.set('busca', filtros.busca);
  if (filtros.acao) params.set('acao', filtros.acao);
  if (filtros.entidade) params.set('entidade', filtros.entidade);
  if (filtros.de) params.set('de', filtros.de);
  if (filtros.ate) params.set('ate', filtros.ate);
  return `?${params.toString()}`;
};

/** Somente Master (Admin e Cliente = 403). Mais recente primeiro; 400 por campo (`errors`). */
export const listAuditoria = (
  filtros: AuditoriaFiltros,
  pageIndex: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<Paged<RegistroAuditoria>> =>
  apiRequest<Paged<RegistroAuditoria>>(`/auditoria${toQuery(filtros, pageIndex, pageSize)}`, { signal });

/** Valores distintos de ação e entidade já gravados (até 500 e 200). */
export const getOpcoesAuditoria = (signal?: AbortSignal): Promise<OpcoesAuditoria> =>
  apiRequest<OpcoesAuditoria>('/auditoria/opcoes', { signal });
