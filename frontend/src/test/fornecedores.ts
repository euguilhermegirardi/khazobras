import { http, HttpResponse } from 'msw';
import type { Fornecedor, FornecedorRequest } from '@/interfaces/fornecedores';
import { API } from './server';

/** Dados e API simulada da tela Fornecedores (Admin/Master). Formato real do backend (backend/docs/API.md). */
export const ROTA = '/admin/fornecedores';

export const ID_FORN_1 = '40000000-0000-0000-0000-000000000001';
export const ID_FORN_2 = '40000000-0000-0000-0000-000000000002';
export const ID_FORN_3 = '40000000-0000-0000-0000-000000000003';
export const ID_FORN_4 = '40000000-0000-0000-0000-000000000004';

export const fornecedor = (over: Partial<Fornecedor> = {}): Fornecedor => ({
  id: ID_FORN_1,
  nome: 'Cimento Forte Ltda',
  cnpjCpf: '12.345.678/0001-95',
  contato: 'vendas@cimentoforte.example.com',
  categoria: 'Cimento',
  ativo: true,
  createdAt: '2026-11-01T12:00:00Z',
  updatedAt: '2026-11-01T12:00:00Z',
  ...over,
});

export const CIMENTO = fornecedor();
/** Sem documento, contato nem categoria: tudo null como o backend devolve. */
export const PEDREIRA = fornecedor({
  id: ID_FORN_2,
  nome: 'Pedreira São Jorge',
  cnpjCpf: null,
  contato: null,
  categoria: null,
});
export const MADEIREIRA = fornecedor({
  id: ID_FORN_3,
  nome: 'Madeireira Boa Vista',
  cnpjCpf: '32.165.498/0001-77',
  contato: 'contato@boavista.example.com',
  categoria: 'Madeira',
  ativo: false,
});
/** Mesma categoria de CIMENTO com outra caixa: a lista de categorias não repete. */
export const CIMENTO_CAIXA = fornecedor({
  id: ID_FORN_4,
  nome: 'Depósito Central',
  cnpjCpf: '11122233344',
  contato: '(11) 3000-0004',
  categoria: 'cimento',
});
export const FORNECEDORES_TRES = [CIMENTO, PEDREIRA, MADEIREIRA];

const semAcento = (t: string) => t.toLowerCase();
const digitos = (t: string) => t.replace(/\D/g, '');

/** Filtro do backend (todos no SQL): busca literal em nome/contato/documento, ativo e categoria, sem caixa. */
function filtrar(lista: Fornecedor[], params: URLSearchParams): Fornecedor[] {
  const busca = params.get('busca')?.trim() ?? '';
  const ativo = params.get('ativo');
  const categoria = params.get('categoria')?.trim() ?? '';
  return lista
    .filter((f) => {
      if (busca) {
        const b = semAcento(busca);
        const d = digitos(busca);
        const achou =
          semAcento(f.nome).includes(b) ||
          semAcento(f.contato ?? '').includes(b) ||
          semAcento(f.cnpjCpf ?? '').includes(b) ||
          (d !== '' && digitos(f.cnpjCpf ?? '').includes(d));
        if (!achou) return false;
      }
      if (ativo === 'true' && !f.ativo) return false;
      if (ativo === 'false' && f.ativo) return false;
      if (categoria && semAcento(f.categoria ?? '') !== semAcento(categoria)) return false;
      return true;
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.id.localeCompare(b.id));
}

/**
 * API de fornecedores em memória: GET (com os filtros reais), POST (201), PUT (200/404) e DELETE (204/404).
 * Guarda as URLs do GET e os corpos recebidos; a lista reflete o que foi feito.
 */
export function fornecedoresApi(inicial: Fornecedor[]) {
  let atual = inicial;
  const api = {
    /** `?query` de cada GET /fornecedores (string vazia = sem filtro). */
    consultas: [] as string[],
    posts: [] as FornecedorRequest[],
    puts: [] as { id: string; body: FornecedorRequest }[],
    deletes: [] as string[],
    /** Quantos GETs aconteceram. */
    get gets() {
      return api.consultas.length;
    },
    definir: (nova: Fornecedor[]) => {
      atual = nova;
    },
    handlers: [
      http.get(`${API}/fornecedores`, ({ request }) => {
        const url = new URL(request.url);
        api.consultas.push(url.search);
        return HttpResponse.json(filtrar(atual, url.searchParams));
      }),
      http.post(`${API}/fornecedores`, async ({ request }) => {
        const body = (await request.json()) as FornecedorRequest;
        api.posts.push(body);
        const criado = fornecedor({
          id: '40000000-0000-0000-0000-0000000000aa',
          nome: body.nome,
          cnpjCpf: body.cnpjCpf,
          contato: body.contato,
          categoria: body.categoria,
          ativo: body.ativo,
        });
        atual = [...atual, criado];
        return HttpResponse.json(criado, { status: 201, headers: { Location: `/fornecedores/${criado.id}` } });
      }),
      http.put(`${API}/fornecedores/:id`, async ({ params, request }) => {
        const body = (await request.json()) as FornecedorRequest;
        const id = String(params.id);
        api.puts.push({ id, body });
        const alvo = atual.find((f) => f.id === id);
        if (!alvo) return HttpResponse.json({}, { status: 404 });
        const novo: Fornecedor = { ...alvo, ...body, updatedAt: '2026-12-15T12:00:00Z' };
        atual = atual.map((f) => (f.id === id ? novo : f));
        return HttpResponse.json(novo);
      }),
      http.delete(`${API}/fornecedores/:id`, ({ params }) => {
        const id = String(params.id);
        api.deletes.push(id);
        if (!atual.some((f) => f.id === id)) return HttpResponse.json({}, { status: 404 });
        atual = atual.filter((f) => f.id !== id);
        return new HttpResponse(null, { status: 204 });
      }),
    ],
  };
  return api;
}

export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });

/** Erro 500 do backend: traz o requestId para o suporte. */
export const erro500 = (requestId = 'req-forn-500') =>
  erroJson(500, { requestId, message: 'Erro interno. Informe o código ao suporte.' });
