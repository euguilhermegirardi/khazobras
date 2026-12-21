import { http, HttpResponse } from 'msw';
import type { Obra } from '@/interfaces/obra';
import type { Usuario, UsuarioDetalhe, UsuarioObra } from '@/interfaces/usuario';
import { API } from './server';

/** Dados e API simulada da tela Gestão de usuários (Master). Formato real do backend (backend/docs/API.md). */
export const ROTA = '/admin/usuarios';

export const ID_MASTER = '10000000-0000-0000-0000-000000000001';
export const ID_ADMIN = '10000000-0000-0000-0000-000000000002';
export const ID_CLIENTE = '10000000-0000-0000-0000-000000000003';
export const ID_INATIVO = '10000000-0000-0000-0000-000000000004';

export const OBRA_A = '20000000-0000-0000-0000-00000000000a';
export const OBRA_B = '20000000-0000-0000-0000-00000000000b';
export const OBRA_C = '20000000-0000-0000-0000-00000000000c';

export const usuario = (over: Partial<Usuario> = {}): Usuario => ({
  id: ID_CLIENTE,
  name: 'Ana Cliente',
  email: 'ana@example.com',
  role: 'Client',
  isActive: true,
  createdAt: '2026-10-01T15:00:00Z',
  ...over,
});

export const MASTER = usuario({
  id: ID_MASTER,
  name: 'Marcos Master',
  email: 'marcos@example.com',
  role: 'Master',
  createdAt: '2026-09-01T15:00:00Z',
});
export const ADMIN = usuario({
  id: ID_ADMIN,
  name: 'Alice Admin',
  email: 'alice@example.com',
  role: 'Admin',
  createdAt: '2026-09-15T15:00:00Z',
});
export const CLIENTE = usuario();
export const INATIVO = usuario({
  id: ID_INATIVO,
  name: 'Ivo Inativo',
  email: 'ivo@example.com',
  role: 'Client',
  isActive: false,
  createdAt: '2026-10-05T15:00:00Z',
});
export const QUATRO = [MASTER, ADMIN, CLIENTE, INATIVO];

export const obraDoUsuario = (id: string, nome: string): UsuarioObra => ({ id, nome });
export const OBRA_VINCULADA_A = obraDoUsuario(OBRA_A, 'Residencial Aurora');

export const detalhe = (u: Usuario, obras: UsuarioObra[] = []): UsuarioDetalhe => ({ ...u, obras });

export const obra = (id: string, nome: string): Obra => ({
  id,
  nome,
  endereco: null,
  valorContratado: 100000,
  dataInicio: '2026-01-10',
  dataPrevisaoTermino: '2026-12-31',
  status: 'EmAndamento',
  createdAt: '2026-01-05T12:00:00Z',
  clienteNome: null,
});

export const OBRAS_TRES = [
  obra(OBRA_A, 'Residencial Aurora'),
  obra(OBRA_B, 'Edifício Boa Vista'),
  obra(OBRA_C, 'Galpão Central'),
];

export const pagedObras = (items: Obra[], totalItems = items.length) => ({
  totalItems,
  pageIndex: 0,
  pageSize: 100,
  items,
});

/** GET /users (array simples). Devolve também o contador de chamadas e permite trocar a lista (simula refetch). */
export function listaApi(inicial: Usuario[]) {
  let lista = inicial;
  const api = {
    chamadas: 0,
    definir: (nova: Usuario[]) => {
      lista = nova;
    },
    handler: http.get(`${API}/users`, () => {
      api.chamadas += 1;
      return HttpResponse.json(lista);
    }),
  };
  return api;
}

export const listaComErro = (status = 500, body: unknown = { requestId: 'req-users-500', message: 'Erro interno.' }) =>
  http.get(`${API}/users`, () => HttpResponse.json(body as Record<string, unknown>, { status }));

/** GET /obras?pageIndex=0&pageSize=100 (guarda as query strings recebidas). */
export function obrasApi(items: Obra[], totalItems = items.length) {
  const api = {
    consultas: [] as URLSearchParams[],
    handler: http.get(`${API}/obras`, ({ request }) => {
      api.consultas.push(new URL(request.url).searchParams);
      return HttpResponse.json(pagedObras(items, totalItems));
    }),
  };
  return api;
}

/** Corpo de erro JSON com status, para `server.use`. */
export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });
