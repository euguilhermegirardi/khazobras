import { http, HttpResponse } from 'msw';
import type { Prestador, PrestadorRequest } from '@/interfaces/prestadores';
import { API } from './server';

/** Dados e API simulada da tela Prestadores (Admin/Master, por obra). Formato real do backend (backend/docs/API.md). */
export const OBRA_ID = '33333333-3333-3333-3333-333333333333';
export const ROTA = `/admin/obras/${OBRA_ID}/prestadores`;

export const ID_PREST_1 = '50000000-0000-0000-0000-000000000001';
export const ID_PREST_2 = '50000000-0000-0000-0000-000000000002';
export const ID_PREST_3 = '50000000-0000-0000-0000-000000000003';

export const prestador = (over: Partial<Prestador> = {}): Prestador => ({
  id: ID_PREST_1,
  obraId: OBRA_ID,
  nome: 'Carlos Pedreiro',
  funcao: 'Pedreiro',
  valorContrato: 15000.5,
  createdAt: '2026-11-01T12:00:00Z',
  updatedAt: '2026-11-01T12:00:00Z',
  ...over,
});

export const CARLOS = prestador();
/** Sem função nem valor: tudo null como o backend devolve. */
export const JOAO = prestador({ id: ID_PREST_2, nome: 'João Ajudante', funcao: null, valorContrato: null });
export const MARCOS = prestador({
  id: ID_PREST_3,
  nome: 'Eletricista Marcos Souza',
  funcao: 'Eletricista',
  valorContrato: 22300.9,
});
export const PRESTADORES_TRES = [CARLOS, JOAO, MARCOS];

const minusculo = (t: string) => t.toLowerCase();

/** Filtro do backend (no SQL): `busca` literal, sem caixa, contida em nome ou função; ordenado por nome, depois id. */
function filtrar(lista: Prestador[], params: URLSearchParams): Prestador[] {
  const busca = params.get('busca')?.trim() ?? '';
  return lista
    .filter((p) => {
      if (!busca) return true;
      const b = minusculo(busca);
      return minusculo(p.nome).includes(b) || minusculo(p.funcao ?? '').includes(b);
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.id.localeCompare(b.id));
}

/**
 * API de prestadores em memória (rotas aninhadas na obra): GET (com `busca`), POST (201), PUT (200/404) e DELETE
 * (204/404). Guarda as URLs do GET, os corpos recebidos e o `obraId` de TODA chamada (para provar que a rota o leva).
 */
export function prestadoresApi(inicial: Prestador[]) {
  let atual = inicial;
  const api = {
    /** `?query` de cada GET (string vazia = sem filtro). */
    consultas: [] as string[],
    posts: [] as PrestadorRequest[],
    puts: [] as { id: string; body: PrestadorRequest }[],
    deletes: [] as string[],
    /** `obraId` da rota de cada chamada (GET, POST, PUT e DELETE), na ordem. */
    obras: [] as string[],
    get gets() {
      return api.consultas.length;
    },
    get chamadas() {
      return api.obras.length;
    },
    definir: (nova: Prestador[]) => {
      atual = nova;
    },
    handlers: [
      http.get(`${API}/obras/:obraId/prestadores`, ({ params, request }) => {
        const url = new URL(request.url);
        api.obras.push(String(params.obraId));
        api.consultas.push(url.search);
        return HttpResponse.json(filtrar(atual, url.searchParams));
      }),
      http.post(`${API}/obras/:obraId/prestadores`, async ({ params, request }) => {
        const body = (await request.json()) as PrestadorRequest;
        api.obras.push(String(params.obraId));
        api.posts.push(body);
        const criado = prestador({
          id: '50000000-0000-0000-0000-0000000000aa',
          nome: body.nome,
          funcao: body.funcao,
          valorContrato: body.valorContrato,
        });
        atual = [...atual, criado];
        return HttpResponse.json(criado, {
          status: 201,
          headers: { Location: `/obras/${OBRA_ID}/prestadores/${criado.id}` },
        });
      }),
      http.put(`${API}/obras/:obraId/prestadores/:id`, async ({ params, request }) => {
        const body = (await request.json()) as PrestadorRequest;
        const id = String(params.id);
        api.obras.push(String(params.obraId));
        api.puts.push({ id, body });
        const alvo = atual.find((p) => p.id === id);
        if (!alvo) return HttpResponse.json({}, { status: 404 });
        const novo: Prestador = { ...alvo, ...body, updatedAt: '2026-12-15T12:00:00Z' };
        atual = atual.map((p) => (p.id === id ? novo : p));
        return HttpResponse.json(novo);
      }),
      http.delete(`${API}/obras/:obraId/prestadores/:id`, ({ params }) => {
        const id = String(params.id);
        api.obras.push(String(params.obraId));
        api.deletes.push(id);
        if (!atual.some((p) => p.id === id)) return HttpResponse.json({}, { status: 404 });
        atual = atual.filter((p) => p.id !== id);
        return new HttpResponse(null, { status: 204 });
      }),
    ],
  };
  return api;
}

export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });

/** Erro 500 do backend: traz o requestId para o suporte. */
export const erro500 = (requestId = 'req-prest-500') =>
  erroJson(500, { requestId, message: 'Erro interno. Informe o código ao suporte.' });
