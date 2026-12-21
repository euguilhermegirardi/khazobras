import { http, HttpResponse } from 'msw';
import type { Obra, ObraRequest, ObraStatusRequest, ObraUpdateRequest } from '@/interfaces/obra';
import { API } from './server';

/** Dados e API simulada do cadastro de obras (Admin/Master). Formato real do backend (backend/docs/API.md). */
export const ID_OBRA_1 = '22222222-2222-2222-2222-222222222222';
export const ID_OBRA_2 = '33333333-3333-3333-3333-333333333333';
export const ID_OBRA_NOVA = '44444444-4444-4444-4444-444444444444';

export const obra = (over: Partial<Obra> = {}): Obra => ({
  id: ID_OBRA_1,
  nome: 'Residencial Aurora',
  endereco: 'Rua das Flores, 100',
  valorContratado: 1500000,
  dataInicio: '2026-03-01',
  dataPrevisaoTermino: '2026-12-15',
  status: 'EmAndamento',
  createdAt: '2026-02-20T12:00:00Z',
  clienteNome: null,
  ...over,
});

export const AURORA = obra();
export const HORIZONTE = obra({
  id: ID_OBRA_2,
  nome: 'Edifício Horizonte',
  status: 'Concluida',
  valorContratado: 800000,
  clienteNome: 'Maria Souza',
});

const STATUS_DA_RESPOSTA: Record<ObraStatusRequest, Obra['status']> = {
  em_andamento: 'EmAndamento',
  concluida: 'Concluida',
  pausada: 'Pausada',
};

/**
 * API de obras em memória: GET (paginado, mais nova primeiro), POST (201) e PUT (200/404). Guarda os corpos recebidos;
 * a lista reflete o que foi feito.
 */
export function obrasApi(inicial: Obra[]) {
  let atual = inicial;
  const api = {
    posts: [] as ObraRequest[],
    puts: [] as { id: string; body: ObraUpdateRequest }[],
    /** Quantos GETs /obras aconteceram. */
    gets: 0,
    handlers: [
      http.get(`${API}/obras`, ({ request }) => {
        api.gets += 1;
        const params = new URL(request.url).searchParams;
        const pageIndex = Number(params.get('pageIndex') ?? 0);
        const pageSize = Number(params.get('pageSize') ?? 20);
        const items = atual.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
        return HttpResponse.json({ totalItems: atual.length, pageIndex, pageSize, items });
      }),
      http.post(`${API}/obras`, async ({ request }) => {
        const body = (await request.json()) as ObraRequest;
        api.posts.push(body);
        const criada = obra({
          ...body,
          clienteNome: body.clienteNome ?? null,
          id: ID_OBRA_NOVA,
          status: 'EmAndamento',
          createdAt: '2026-12-20T12:00:00Z',
        });
        atual = [criada, ...atual];
        return HttpResponse.json(criada, { status: 201, headers: { Location: `/obras/${criada.id}` } });
      }),
      http.put(`${API}/obras/:id`, async ({ params, request }) => {
        const body = (await request.json()) as ObraUpdateRequest;
        const id = String(params.id);
        api.puts.push({ id, body });
        const alvo = atual.find((o) => o.id === id);
        if (!alvo) return HttpResponse.json({}, { status: 404 });
        // Substituição completa: clienteNome ausente/null limpa, como no backend.
        const nova: Obra = {
          ...alvo,
          ...body,
          clienteNome: body.clienteNome ?? null,
          status: STATUS_DA_RESPOSTA[body.status],
        };
        atual = atual.map((o) => (o.id === id ? nova : o));
        return HttpResponse.json(nova);
      }),
    ],
  };
  return api;
}

export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });

/** Erro 500 do backend: traz o requestId para o suporte. */
export const erro500 = (requestId = 'req-obra-500') =>
  erroJson(500, { requestId, message: 'Erro interno. Informe o código ao suporte.' });

/** 400 de validação por campo, no formato do ASP.NET (`errors` com a chave em PascalCase). */
export const erro400 = (errors: Record<string, string[]>) =>
  erroJson(400, { title: 'One or more validation errors occurred.', status: 400, errors });
