import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

export const API = 'http://localhost:5285';

/**
 * Servidor MSW compartilhado. Cada teste registra seus handlers com server.use(...).
 * Handler inicial (sobrevive ao resetHandlers): o sino de notificações do topbar do cliente busca a lista em toda
 * tela da visão cliente; o teste da tela que não trata disso recebe a lista vazia (server.use sobrescreve).
 */
export const server = setupServer(http.get(`${API}/notificacoes/minhas`, () => HttpResponse.json([])));
