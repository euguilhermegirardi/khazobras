import { http, HttpResponse } from 'msw';
import type {
  EstoqueItem,
  EstoqueItemRequest,
  EstoqueMovimentacao,
  EstoqueMovimentacaoRequest,
} from '@/interfaces/estoque';
import { API } from './server';

/** Dados e API simulada da tela Estoque (Admin/Master, por obra). Formato real do backend (backend/docs/API.md). */
export const OBRA_ID = '33333333-3333-3333-3333-333333333333';
export const ROTA = `/admin/obras/${OBRA_ID}/estoque`;

/** Ids com caracteres que precisam de codificação na URL (`encodeURIComponent`). */
export const OBRA_ESPECIAL = 'obra 1&x#y?z';
export const ITEM_ESPECIAL = 'item 1#a&b?c';
export const ROTA_ESPECIAL = `/admin/obras/${encodeURIComponent(OBRA_ESPECIAL)}/estoque`;

export const ID_CIMENTO = '60000000-0000-0000-0000-000000000001';
export const ID_AREIA = '60000000-0000-0000-0000-000000000002';
export const ID_TINTA = '60000000-0000-0000-0000-000000000003';

export const item = (over: Partial<EstoqueItem> = {}): EstoqueItem => ({
  id: ID_CIMENTO,
  obraId: OBRA_ID,
  nome: 'Cimento CP-II',
  unidade: 'saco',
  quantidadeAtual: 120,
  createdAt: '2026-11-01T12:00:00Z',
  updatedAt: '2026-11-01T12:00:00Z',
  ...over,
});

export const CIMENTO = item();
export const AREIA = item({ id: ID_AREIA, nome: 'Areia média lavada', unidade: 'm³', quantidadeAtual: 18.5 });
/** Saldo zero e nenhuma movimentação: pode ser removida. */
export const TINTA = item({ id: ID_TINTA, nome: 'Tinta acrílica branca 18 L', unidade: 'lata', quantidadeAtual: 0 });
export const ITENS_TRES = [CIMENTO, AREIA, TINTA];

export const movimentacao = (over: Partial<EstoqueMovimentacao> = {}): EstoqueMovimentacao => ({
  id: '61000000-0000-0000-0000-000000000001',
  itemId: ID_CIMENTO,
  tipo: 'Entrada',
  quantidade: 100,
  data: '2026-11-01',
  createdAt: '2026-11-01T12:00:00Z',
  ...over,
});

/** Histórico do cimento na ordem do backend (data desc, depois createdAt desc). */
export const HISTORICO_CIMENTO: EstoqueMovimentacao[] = [
  movimentacao({ id: '61000000-0000-0000-0000-000000000004', tipo: 'Saida', quantidade: 30, data: '2026-12-10' }),
  movimentacao({ id: '61000000-0000-0000-0000-000000000003', tipo: 'Entrada', quantidade: 100.5, data: '2026-12-05' }),
  movimentacao({ id: '61000000-0000-0000-0000-000000000002', tipo: 'Saida', quantidade: 20, data: '2026-11-20' }),
  movimentacao({ id: '61000000-0000-0000-0000-000000000001', tipo: 'Entrada', quantidade: 69.5, data: '2026-11-01' }),
];

const MAX_CENTAVOS = 999_999_999_999;
const centavos = (n: number) => Math.round(n * 100);
const minusculo = (t: string) => t.toLowerCase();

export const MSG_SALDO = 'Saldo insuficiente: a saída é maior que a quantidade em estoque.';
export const MSG_LIMITE = 'O saldo ultrapassa o limite permitido.';
export const MSG_COM_MOVIMENTACOES = 'Este item tem movimentações e não pode ser removido.';

export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });

/** Erro 500 do backend: traz o requestId para o suporte. */
export const erro500 = (requestId = 'req-estoque-500') =>
  erroJson(500, { requestId, message: 'Erro interno. Informe o código ao suporte.' });

/**
 * API de estoque em memória (rotas aninhadas na obra), com a regra de saldo do backend: entrada soma, saída subtrai,
 * saída maior que o saldo = 409 (nada gravado), entrada acima do limite = 409, item com movimentações não é removido
 * (409), item sem movimentações sai (204), item novo nasce com saldo 0 (o corpo só tem nome e unidade).
 * Guarda o caminho BRUTO (codificado) de TODA chamada, para provar a codificação dos ids.
 */
export function estoqueApi(inicial: EstoqueItem[], historicos: Record<string, EstoqueMovimentacao[]> = {}) {
  let itens = inicial.map((i) => ({ ...i }));
  const movs: Record<string, EstoqueMovimentacao[]> = Object.fromEntries(
    Object.entries(historicos).map(([id, lista]) => [id, [...lista]]),
  );
  let proximoItem = 0;
  let proximaMov = 0;

  const api = {
    /** Caminho + query, como foi enviado (sem decodificar), de cada chamada, na ordem. */
    caminhos: [] as string[],
    /** `?query` de cada GET da lista (string vazia = sem filtro). */
    consultas: [] as string[],
    posts: [] as Record<string, unknown>[],
    puts: [] as { id: string; body: Record<string, unknown> }[],
    deletes: [] as string[],
    /** POSTs de movimentação aceitos ou recusados (corpo recebido). */
    movimentacoesEnviadas: [] as { itemId: string; body: EstoqueMovimentacaoRequest }[],
    /** Quantas movimentações foram realmente gravadas (um 409 não grava). */
    get gravadas() {
      return Object.values(movs).reduce((soma, lista) => soma + lista.length, 0) - totalInicial;
    },
    get gets() {
      return api.consultas.length;
    },
    get chamadas() {
      return api.caminhos.length;
    },
    saldo: (id: string) => itens.find((i) => i.id === id)?.quantidadeAtual,
    definir: (novos: EstoqueItem[]) => {
      itens = novos.map((i) => ({ ...i }));
    },
    handlers: [] as ReturnType<typeof http.get>[],
  };
  const totalInicial = Object.values(movs).reduce((soma, lista) => soma + lista.length, 0);

  const registrar = (request: Request) => {
    const url = new URL(request.url);
    api.caminhos.push(`${url.pathname}${url.search}`);
    return url;
  };

  api.handlers = [
    http.get(`${API}/obras/:obraId/estoque/itens`, ({ request }) => {
      const url = registrar(request);
      api.consultas.push(url.search);
      const busca = minusculo(url.searchParams.get('busca')?.trim() ?? '');
      const lista = itens
        .filter((i) => !busca || minusculo(i.nome).includes(busca) || minusculo(i.unidade).includes(busca))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.id.localeCompare(b.id));
      return HttpResponse.json(lista);
    }),
    http.post(`${API}/obras/:obraId/estoque/itens`, async ({ request }) => {
      registrar(request);
      const body = (await request.json()) as EstoqueItemRequest & Record<string, unknown>;
      api.posts.push(body);
      proximoItem += 1;
      const criado = item({
        id: `60000000-0000-0000-0000-0000000000a${proximoItem}`,
        nome: body.nome,
        unidade: body.unidade,
        quantidadeAtual: 0,
        createdAt: '2026-12-16T12:00:00Z',
        updatedAt: '2026-12-16T12:00:00Z',
      });
      itens = [...itens, criado];
      return HttpResponse.json(criado, {
        status: 201,
        headers: { Location: `/obras/${OBRA_ID}/estoque/itens/${criado.id}` },
      });
    }),
    http.put(`${API}/obras/:obraId/estoque/itens/:id`, async ({ params, request }) => {
      registrar(request);
      const body = (await request.json()) as Record<string, unknown>;
      const id = String(params.id);
      api.puts.push({ id, body });
      const alvo = itens.find((i) => i.id === id);
      if (!alvo) return erroJson(404);
      // O backend altera só nome e unidade; o saldo nunca vem do corpo.
      const novo: EstoqueItem = {
        ...alvo,
        nome: String(body.nome),
        unidade: String(body.unidade),
        updatedAt: '2026-12-16T13:00:00Z',
      };
      itens = itens.map((i) => (i.id === id ? novo : i));
      return HttpResponse.json(novo);
    }),
    http.delete(`${API}/obras/:obraId/estoque/itens/:id`, ({ params, request }) => {
      registrar(request);
      const id = String(params.id);
      api.deletes.push(id);
      if (!itens.some((i) => i.id === id)) return erroJson(404);
      if ((movs[id]?.length ?? 0) > 0) return erroJson(409, { message: MSG_COM_MOVIMENTACOES });
      itens = itens.filter((i) => i.id !== id);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${API}/obras/:obraId/estoque/itens/:id/movimentacoes`, ({ params, request }) => {
      registrar(request);
      const id = String(params.id);
      if (!itens.some((i) => i.id === id)) return erroJson(404);
      return HttpResponse.json((movs[id] ?? []).slice(0, 500));
    }),
    http.post(`${API}/obras/:obraId/estoque/itens/:id/movimentacoes`, async ({ params, request }) => {
      registrar(request);
      const id = String(params.id);
      const body = (await request.json()) as EstoqueMovimentacaoRequest;
      api.movimentacoesEnviadas.push({ itemId: id, body });
      const alvo = itens.find((i) => i.id === id);
      if (!alvo) return erroJson(404);
      const delta = body.tipo === 'entrada' ? centavos(body.quantidade) : -centavos(body.quantidade);
      const novoSaldo = centavos(alvo.quantidadeAtual) + delta;
      if (novoSaldo < 0) return erroJson(409, { message: MSG_SALDO });
      if (novoSaldo > MAX_CENTAVOS) return erroJson(409, { message: MSG_LIMITE });
      proximaMov += 1;
      const gravada = movimentacao({
        id: `61000000-0000-0000-0000-0000000000b${proximaMov}`,
        itemId: id,
        tipo: body.tipo === 'entrada' ? 'Entrada' : 'Saida',
        quantidade: body.quantidade,
        data: body.data,
        createdAt: '2026-12-16T14:30:00Z',
      });
      movs[id] = [gravada, ...(movs[id] ?? [])];
      itens = itens.map((i) => (i.id === id ? { ...i, quantidadeAtual: novoSaldo / 100 } : i));
      return HttpResponse.json({ movimentacao: gravada, quantidadeAtual: novoSaldo / 100 }, { status: 201 });
    }),
  ];
  return api;
}
