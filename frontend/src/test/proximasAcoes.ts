import { http, HttpResponse } from 'msw';
import type { ProximaAcao, ProximaAcaoRequest } from '@/interfaces/proximasAcoes';
import { API } from './server';

/** Dados e API simulada da tela Próximas ações (Admin/Master, por obra). Formato real do backend (backend/docs/API.md). */
export const OBRA_ID = '33333333-3333-3333-3333-333333333333';
export const ROTA = `/admin/obras/${OBRA_ID}/proximas-acoes`;

export const ID_ACAO_1 = '60000000-0000-0000-0000-000000000001';
export const ID_ACAO_2 = '60000000-0000-0000-0000-000000000002';
export const ID_ACAO_3 = '60000000-0000-0000-0000-000000000003';
export const ID_ACAO_4 = '60000000-0000-0000-0000-000000000004';
export const ID_ACAO_5 = '60000000-0000-0000-0000-000000000005';

const STATUS_RESPOSTA = { pendente: 'Pendente', em_andamento: 'EmAndamento', concluida: 'Concluida' } as const;

export const acao = (over: Partial<ProximaAcao> = {}): ProximaAcao => ({
  id: ID_ACAO_1,
  obraId: OBRA_ID,
  descricao: 'Pedir cimento para a laje do 2º andar',
  responsavel: 'Fornecedor Silva',
  prazo: '2026-12-10',
  status: 'EmAndamento',
  atrasada: true,
  createdAt: '2026-12-01T12:00:00Z',
  updatedAt: '2026-12-01T12:00:00Z',
  ...over,
});

/** Vencida e em andamento: a API marca `atrasada`. */
export const ATRASADA = acao();
export const CONCLUIDA = acao({
  id: ID_ACAO_2,
  descricao: 'Contratar o eletricista',
  responsavel: 'Obra',
  prazo: '2026-12-05',
  status: 'Concluida',
  atrasada: false,
});
/** Sem prazo e sem responsável: tudo null como o backend devolve. */
export const SEM_PRAZO = acao({
  id: ID_ACAO_3,
  descricao: 'Revisar o projeto hidráulico',
  responsavel: null,
  prazo: null,
  status: 'Pendente',
  atrasada: false,
});
export const FUTURA = acao({
  id: ID_ACAO_4,
  descricao: 'Agendar a concretagem',
  responsavel: 'Equipe de estrutura',
  prazo: '2027-01-15',
  status: 'Pendente',
  atrasada: false,
});
export const ACOES_QUATRO = [ATRASADA, CONCLUIDA, SEM_PRAZO, FUTURA];

const minusculo = (t: string) => t.toLowerCase();

/** Filtro do backend (no SQL): `busca` literal em descrição ou responsável e `status` em snake_case. */
function filtrar(lista: ProximaAcao[], params: URLSearchParams): ProximaAcao[] {
  const busca = params.get('busca')?.trim() ?? '';
  const status = params.get('status');
  return lista.filter((a) => {
    if (status && STATUS_RESPOSTA[status as keyof typeof STATUS_RESPOSTA] !== a.status) return false;
    if (!busca) return true;
    const b = minusculo(busca);
    return minusculo(a.descricao).includes(b) || minusculo(a.responsavel ?? '').includes(b);
  });
}

/**
 * API de próximas ações em memória (rotas aninhadas na obra): GET (com `busca` e `status`), POST (201), PUT (200/404) e
 * DELETE (204/404). Guarda as URLs do GET, os corpos recebidos e o `obraId` de TODA chamada.
 */
export function proximasAcoesApi(inicial: ProximaAcao[]) {
  let atual = inicial;
  const api = {
    /** `?query` de cada GET (string vazia = sem filtro). */
    consultas: [] as string[],
    posts: [] as ProximaAcaoRequest[],
    puts: [] as { id: string; body: ProximaAcaoRequest }[],
    deletes: [] as string[],
    /** `obraId` da rota de cada chamada (GET, POST, PUT e DELETE), na ordem. */
    obras: [] as string[],
    get gets() {
      return api.consultas.length;
    },
    get chamadas() {
      return api.obras.length;
    },
    definir: (nova: ProximaAcao[]) => {
      atual = nova;
    },
    handlers: [
      http.get(`${API}/obras/:obraId/proximas-acoes`, ({ params, request }) => {
        const url = new URL(request.url);
        api.obras.push(String(params.obraId));
        api.consultas.push(url.search);
        return HttpResponse.json(filtrar(atual, url.searchParams));
      }),
      http.post(`${API}/obras/:obraId/proximas-acoes`, async ({ params, request }) => {
        const body = (await request.json()) as ProximaAcaoRequest;
        api.obras.push(String(params.obraId));
        api.posts.push(body);
        const criada = acao({
          id: '60000000-0000-0000-0000-0000000000aa',
          ...body,
          status: STATUS_RESPOSTA[body.status],
          atrasada: false,
        });
        atual = [...atual, criada];
        return HttpResponse.json(criada, {
          status: 201,
          headers: { Location: `/obras/${OBRA_ID}/proximas-acoes/${criada.id}` },
        });
      }),
      http.put(`${API}/obras/:obraId/proximas-acoes/:id`, async ({ params, request }) => {
        const body = (await request.json()) as ProximaAcaoRequest;
        const id = String(params.id);
        api.obras.push(String(params.obraId));
        api.puts.push({ id, body });
        const alvo = atual.find((a) => a.id === id);
        if (!alvo) return HttpResponse.json({}, { status: 404 });
        const nova: ProximaAcao = {
          ...alvo,
          ...body,
          status: STATUS_RESPOSTA[body.status],
          atrasada: false,
          updatedAt: '2026-12-18T12:00:00Z',
        };
        atual = atual.map((a) => (a.id === id ? nova : a));
        return HttpResponse.json(nova);
      }),
      http.delete(`${API}/obras/:obraId/proximas-acoes/:id`, ({ params }) => {
        const id = String(params.id);
        api.obras.push(String(params.obraId));
        api.deletes.push(id);
        if (!atual.some((a) => a.id === id)) return HttpResponse.json({}, { status: 404 });
        atual = atual.filter((a) => a.id !== id);
        return new HttpResponse(null, { status: 204 });
      }),
    ],
  };
  return api;
}

export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });

/** Erro 500 do backend: traz o requestId para o suporte. */
export const erro500 = (requestId = 'req-acoes-500') =>
  erroJson(500, { requestId, message: 'Erro interno. Informe o código ao suporte.' });
