import { apiRequest } from '@/services/apiClient';
import type { Notificacao } from '@/interfaces/notificacao';

/** Só as notificações do próprio usuário; array puro, sem paginação nem filtros. */
export const listMinhasNotificacoes = (signal?: AbortSignal): Promise<Notificacao[]> =>
  apiRequest<Notificacao[]>('/notificacoes/minhas', { signal });

/** 204 sem corpo; 403 se não for da pessoa; 404 se não existir. */
export const marcarNotificacaoLida = (id: string): Promise<void> =>
  apiRequest(`/notificacoes/${encodeURIComponent(id)}/marcar-lida`, { method: 'POST' });
