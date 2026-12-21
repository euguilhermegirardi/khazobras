import { http, HttpResponse } from 'msw';
import type { Clima, CondicaoTrabalho, Rdo, RdoRequest, RdoResumo } from '@/interfaces/rdo';
import { API } from './server';

/** Dados e API simulada da tela RDO (Admin/Master, por obra). Formato real do backend (backend/docs/API.md > RDO). */
export const OBRA_ID = '44444444-4444-4444-4444-444444444444';
export const ROTA = `/admin/obras/${OBRA_ID}/rdo`;

// Mapas escritos à mão de propósito (não importam os do módulo): se o módulo errar o vocabulário, o teste acusa.
const CLIMA: Record<string, Clima> = { sol: 'Sol', nublado: 'Nublado', chuva: 'Chuva', chuva_forte: 'ChuvaForte' };
const CONDICAO: Record<string, CondicaoTrabalho> = {
  normal: 'Normal',
  parcial: 'Parcial',
  paralisado: 'Paralisado',
};

export const rdoId = (n: number) => `60000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

export const rdo = (over: Partial<Rdo> = {}): Rdo => ({
  id: rdoId(1),
  obraId: OBRA_ID,
  data: '2026-12-18',
  climaManha: 'Sol',
  climaTarde: 'ChuvaForte',
  condicaoTrabalho: 'Parcial',
  equipe: [
    { funcao: 'Pedreiro', quantidade: 4 },
    { funcao: 'Servente', quantidade: 2 },
  ],
  totalPessoas: 6,
  servicosExecutados: 'Concretagem da laje do 2º pavimento.',
  ocorrencias: 'Chuva forte às 15h; serviço externo parado.',
  observacoes: null,
  criadoPor: 'Eng. Teste',
  createdAt: '2026-12-18T21:00:00Z',
  updatedAt: '2026-12-18T21:00:00Z',
  ...over,
});

/** Sexta, com ocorrências, equipe de duas funções. */
export const RDO_SEXTA = rdo();
/** Quinta, tudo normal, sem equipe, sem ocorrências. */
export const RDO_QUINTA = rdo({
  id: rdoId(2),
  data: '2026-12-17',
  climaManha: 'Nublado',
  climaTarde: 'Nublado',
  condicaoTrabalho: 'Normal',
  equipe: [],
  totalPessoas: 0,
  servicosExecutados: 'Armação dos pilares.\nConferência das formas.',
  ocorrencias: null,
  observacoes: 'Material de amanhã já está na obra.',
});
/** Quarta, obra parada. */
export const RDO_QUARTA = rdo({
  id: rdoId(3),
  data: '2026-12-16',
  climaManha: 'Chuva',
  climaTarde: 'Chuva',
  condicaoTrabalho: 'Paralisado',
  equipe: [{ funcao: 'Vigia', quantidade: 1 }],
  totalPessoas: 1,
  servicosExecutados: 'Nada executado por causa da chuva.',
  ocorrencias: 'Obra paralisada o dia todo.',
});
export const RDOS_TRES = [RDO_SEXTA, RDO_QUINTA, RDO_QUARTA];

const truncar = (texto: string) => (texto.length > 200 ? `${texto.slice(0, 199)}…` : texto);

export const resumoDe = (r: Rdo): RdoResumo => ({
  id: r.id,
  data: r.data,
  climaManha: r.climaManha,
  climaTarde: r.climaTarde,
  condicaoTrabalho: r.condicaoTrabalho,
  totalPessoas: r.totalPessoas,
  servicosExecutados: truncar(r.servicosExecutados),
  temOcorrencias: r.ocorrencias !== null && r.ocorrencias.trim() !== '',
});

const DUPLICADA = 'Ja existe um RDO desta obra nesta data.';

function dePedido(base: Rdo, body: RdoRequest): Rdo {
  const equipe = body.equipe ?? [];
  return {
    ...base,
    data: body.data,
    climaManha: CLIMA[body.climaManha]!,
    climaTarde: CLIMA[body.climaTarde]!,
    condicaoTrabalho: CONDICAO[body.condicaoTrabalho]!,
    equipe,
    totalPessoas: equipe.reduce((total, e) => total + e.quantidade, 0),
    servicosExecutados: body.servicosExecutados,
    ocorrencias: body.ocorrencias,
    observacoes: body.observacoes,
    updatedAt: '2026-12-20T12:00:00Z',
  };
}

/**
 * API do RDO em memória (rotas aninhadas na obra): GET lista (período inclusivo, data DESC, paginada), GET detalhe,
 * POST (201; 409 em data repetida), PUT (200/404/409) e DELETE (204/404). Guarda as URLs, os corpos e o `obraId` de
 * TODA chamada (para provar que a rota o leva e que o Cliente não faz nenhuma).
 */
export function rdoApi(inicial: Rdo[]) {
  let atual = inicial;
  const api = {
    /** `?query` de cada GET da lista. */
    consultas: [] as string[],
    /** Ids pedidos no GET de detalhe. */
    detalhes: [] as string[],
    posts: [] as RdoRequest[],
    puts: [] as { id: string; body: RdoRequest }[],
    deletes: [] as string[],
    /** `obraId` da rota de cada chamada, na ordem. */
    obras: [] as string[],
    get chamadas() {
      return api.obras.length;
    },
    definir: (nova: Rdo[]) => {
      atual = nova;
    },
    handlers: [
      http.get(`${API}/obras/:obraId/rdo`, ({ params, request }) => {
        const url = new URL(request.url);
        api.obras.push(String(params.obraId));
        api.consultas.push(url.search);
        const inicio = url.searchParams.get('dataInicio');
        const fim = url.searchParams.get('dataFim');
        const pageIndex = Number(url.searchParams.get('pageIndex') ?? 0);
        const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
        const filtrados = atual
          .filter((r) => (!inicio || r.data >= inicio) && (!fim || r.data <= fim))
          .sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id));
        return HttpResponse.json({
          totalItems: filtrados.length,
          pageIndex,
          pageSize,
          items: filtrados.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize).map(resumoDe),
        });
      }),
      http.get(`${API}/obras/:obraId/rdo/:id`, ({ params }) => {
        const id = String(params.id);
        api.obras.push(String(params.obraId));
        api.detalhes.push(id);
        const achado = atual.find((r) => r.id === id);
        return achado ? HttpResponse.json(achado) : HttpResponse.json({}, { status: 404 });
      }),
      http.post(`${API}/obras/:obraId/rdo`, async ({ params, request }) => {
        const body = (await request.json()) as RdoRequest;
        api.obras.push(String(params.obraId));
        api.posts.push(body);
        if (atual.some((r) => r.data === body.data)) {
          return HttpResponse.json({ message: DUPLICADA }, { status: 409 });
        }
        const criado = dePedido(rdo({ id: rdoId(900 + atual.length), createdAt: '2026-12-20T12:00:00Z' }), body);
        atual = [...atual, criado];
        return HttpResponse.json(criado, {
          status: 201,
          headers: { Location: `/obras/${OBRA_ID}/rdo/${criado.id}` },
        });
      }),
      http.put(`${API}/obras/:obraId/rdo/:id`, async ({ params, request }) => {
        const body = (await request.json()) as RdoRequest;
        const id = String(params.id);
        api.obras.push(String(params.obraId));
        api.puts.push({ id, body });
        const alvo = atual.find((r) => r.id === id);
        if (!alvo) return HttpResponse.json({}, { status: 404 });
        if (atual.some((r) => r.id !== id && r.data === body.data)) {
          return HttpResponse.json({ message: DUPLICADA }, { status: 409 });
        }
        const novo = dePedido(alvo, body);
        atual = atual.map((r) => (r.id === id ? novo : r));
        return HttpResponse.json(novo);
      }),
      http.delete(`${API}/obras/:obraId/rdo/:id`, ({ params }) => {
        const id = String(params.id);
        api.obras.push(String(params.obraId));
        api.deletes.push(id);
        if (!atual.some((r) => r.id === id)) return HttpResponse.json({}, { status: 404 });
        atual = atual.filter((r) => r.id !== id);
        return new HttpResponse(null, { status: 204 });
      }),
    ],
  };
  return api;
}

export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });

/** Erro 500 do backend: traz o requestId para o suporte. */
export const erro500 = (requestId = 'req-rdo-500') =>
  erroJson(500, { requestId, message: 'Erro interno. Informe o código ao suporte.' });
