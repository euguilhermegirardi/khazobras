import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { AuditoriaFiltros } from '@/interfaces/auditoria';
import { getOpcoesAuditoria, listAuditoria } from './api';
import { HISTORICO_PAGE_SIZE } from './constants';

export const auditoriaKey = ['auditoria'] as const;

/**
 * Uma página do log com os filtros no servidor. Mantém a página anterior na tela enquanto a próxima carrega.
 * `enabled` fica falso com o período inválido: a tela mostra o erro do campo e nada é pedido.
 */
export const useAuditoria = (filtros: AuditoriaFiltros, pageIndex: number, enabled: boolean) =>
  useQuery({
    queryKey: [...auditoriaKey, 'lista', filtros, pageIndex, HISTORICO_PAGE_SIZE],
    queryFn: ({ signal }) => listAuditoria(filtros, pageIndex, HISTORICO_PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
    enabled,
  });

/** Opções dos seletores. Falhar aqui não bloqueia a tela. */
export const useOpcoesAuditoria = () =>
  useQuery({
    queryKey: [...auditoriaKey, 'opcoes'],
    queryFn: ({ signal }) => getOpcoesAuditoria(signal),
  });
