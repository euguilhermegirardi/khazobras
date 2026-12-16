import { http, HttpResponse } from 'msw';
import type { Oportunidade } from '@/interfaces/pipeline';
import { API } from './server';

/** Dados e API simulada da tela Pipeline (Admin/Master, módulo global). Formato real do backend (backend/docs/API.md). */
export const ROTA = '/admin/pipeline';

/** Id com caracteres que precisam de codificação na URL (`encodeURIComponent`). */
export const ID_ESPECIAL = 'opp 1#a&b?c';

export const ID_SILVA = '70000000-0000-0000-0000-000000000010';
export const ID_CASA = '70000000-0000-0000-0000-000000000008';
export const ID_CLINICA = '70000000-0000-0000-0000-000000000006';
export const ID_PADARIA = '70000000-0000-0000-0000-000000000005';
export const ID_PRADO = '70000000-0000-0000-0000-000000000003';

export const oportunidade = (over: Partial<Oportunidade> = {}): Oportunidade => ({
  id: ID_SILVA,
  nomeClientePotencial: 'Reforma Silva',
  valorEstimado: 150000.5,
  probabilidade: 60,
  etapaFunil: 'Proposta',
  createdAt: '2026-12-15T12:00:00Z',
  updatedAt: '2026-12-15T12:00:00Z',
  ...over,
});

export const SILVA = oportunidade();
export const CASA = oportunidade({
  id: ID_CASA,
  nomeClientePotencial: 'Casa de praia Ferreira',
  valorEstimado: null,
  probabilidade: null,
  etapaFunil: 'Lead',
});
export const CLINICA = oportunidade({
  id: ID_CLINICA,
  nomeClientePotencial: 'Clínica Odontológica Sorriso',
  valorEstimado: 420000,
  probabilidade: 100,
  etapaFunil: 'Ganho',
});
export const PADARIA = oportunidade({
  id: ID_PADARIA,
  nomeClientePotencial: 'Padaria Pão Dourado',
  valorEstimado: 85000.9,
  probabilidade: 0,
  etapaFunil: 'Perdido',
});
export const PRADO = oportunidade({
  id: ID_PRADO,
  nomeClientePotencial: 'Escritório Contábil Prado',
  valorEstimado: 0,
  probabilidade: 10,
  etapaFunil: 'Lead',
});
/** Mais recentes primeiro (ordem do backend). Em aberto: Silva, Casa, Prado (R$ 150.000,50); ganha: Clínica. */
export const OPORTUNIDADES = [SILVA, CASA, CLINICA, PADARIA, PRADO];

/** Dado antigo: etapa fora das seis (a coluna não tem CHECK); só vem sem filtro de etapa. */
export const ANTIGA = oportunidade({
  id: '70000000-0000-0000-0000-000000000002',
  nomeClientePotencial: 'Loja de móveis Bom Gosto',
  valorEstimado: 128000,
  probabilidade: 50,
  etapaFunil: 'Em análise',
});

export const ETAPAS_RESPOSTA: Record<string, string> = {
  lead: 'Lead',
  contato: 'Contato',
  proposta: 'Proposta',
  negociacao: 'Negociacao',
  ganho: 'Ganho',
  perdido: 'Perdido',
};

export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });

/** Erro 500 do backend: traz o requestId para o suporte. */
export const erro500 = (requestId = 'req-pipeline-500') =>
  erroJson(500, { requestId, message: 'Erro interno. Informe o código ao suporte.' });

/** Corpo 400 do backend (campos em PascalCase). */
export const erro400 = (errors: Record<string, string[]>) =>
  erroJson(400, { title: 'One or more validation errors occurred.', status: 400, errors });

const centavos = (n: number) => Math.round(n * 100);

/**
 * API de pipeline em memória, com as regras do backend: GET com `busca` (literal, sem caixa, só no nome) e `etapa`
 * (fora da lista = 400; dado antigo só aparece sem filtro), POST (201, etapa obrigatória), PUT de substituição
 * completa (404 antes do corpo; omitir valor/probabilidade os zera), DELETE (204; 404 se não existe). A resposta
 * traz a etapa em PascalCase. Guarda o caminho BRUTO (codificado) de TODA chamada para provar a codificação dos ids.
 */
export function pipelineApi(inicial: Oportunidade[]) {
  let lista = inicial.map((o) => ({ ...o }));
  let proximo = 0;

  const api = {
    /** Caminho + query, como foi enviado (sem decodificar), de cada chamada, na ordem. */
    caminhos: [] as string[],
    /** `?query` de cada GET da lista (string vazia = sem filtro). */
    consultas: [] as string[],
    /** Corpo recebido em cada POST (cru, para provar que não há campo extra). */
    posts: [] as Record<string, unknown>[],
    puts: [] as { id: string; body: Record<string, unknown> }[],
    deletes: [] as string[],
    /** Authorization de cada chamada. */
    autorizacoes: [] as string[],
    get gets() {
      return api.consultas.length;
    },
    get chamadas() {
      return api.caminhos.length;
    },
    atual: () => lista.map((o) => ({ ...o })),
    definir: (novas: Oportunidade[]) => {
      lista = novas.map((o) => ({ ...o }));
    },
    handlers: [] as ReturnType<typeof http.get>[],
  };

  const registrar = (request: Request) => {
    const url = new URL(request.url);
    api.caminhos.push(`${url.pathname}${url.search}`);
    api.autorizacoes.push(request.headers.get('authorization') ?? '');
    return url;
  };

  /** Validação do corpo (POST e PUT): só o que a tela pode errar sem validação local; devolve os erros por campo. */
  const validar = (body: Record<string, unknown>) => {
    const errors: Record<string, string[]> = {};
    if (typeof body.nomeClientePotencial !== 'string' || body.nomeClientePotencial.trim() === '')
      errors.NomeClientePotencial = ['O nome do cliente potencial é obrigatório.'];
    if (typeof body.etapaFunil !== 'string' || !(body.etapaFunil.toLowerCase() in ETAPAS_RESPOSTA))
      errors.EtapaFunil = ['A etapa do funil é inválida.'];
    return errors;
  };

  const montar = (base: Oportunidade, body: Record<string, unknown>, updatedAt: string): Oportunidade => ({
    ...base,
    nomeClientePotencial: String(body.nomeClientePotencial).trim(),
    valorEstimado: typeof body.valorEstimado === 'number' ? body.valorEstimado : null,
    probabilidade: typeof body.probabilidade === 'number' ? body.probabilidade : null,
    etapaFunil: ETAPAS_RESPOSTA[String(body.etapaFunil).toLowerCase()] ?? '',
    updatedAt,
  });

  api.handlers = [
    http.get(`${API}/pipeline`, ({ request }) => {
      const url = registrar(request);
      api.consultas.push(url.search);
      const busca = (url.searchParams.get('busca') ?? '').trim().toLowerCase();
      const etapa = (url.searchParams.get('etapa') ?? '').trim().toLowerCase();
      if (etapa !== '' && !(etapa in ETAPAS_RESPOSTA)) return erro400({ Etapa: ['Etapa inválida.'] });
      const filtrada = lista
        .filter((o) => busca === '' || o.nomeClientePotencial.toLowerCase().includes(busca))
        .filter((o) => etapa === '' || o.etapaFunil.toLowerCase() === ETAPAS_RESPOSTA[etapa]?.toLowerCase());
      return HttpResponse.json(filtrada);
    }),
    http.post(`${API}/pipeline`, async ({ request }) => {
      registrar(request);
      const body = (await request.json()) as Record<string, unknown>;
      api.posts.push(body);
      const errors = validar(body);
      if (Object.keys(errors).length > 0) return erro400(errors);
      proximo += 1;
      const criada = montar(
        oportunidade({
          id: `70000000-0000-0000-0000-0000000000a${proximo}`,
          createdAt: '2026-12-16T12:00:00Z',
        }),
        body,
        '2026-12-16T12:00:00Z',
      );
      lista = [criada, ...lista];
      return HttpResponse.json(criada, { status: 201, headers: { Location: `/pipeline/${criada.id}` } });
    }),
    http.get(`${API}/pipeline/:id`, ({ params, request }) => {
      registrar(request);
      const achada = lista.find((o) => o.id === String(params.id));
      return achada ? HttpResponse.json(achada) : erroJson(404);
    }),
    http.put(`${API}/pipeline/:id`, async ({ params, request }) => {
      registrar(request);
      const id = String(params.id);
      const body = (await request.json()) as Record<string, unknown>;
      api.puts.push({ id, body });
      const alvo = lista.find((o) => o.id === id);
      if (!alvo) return erroJson(404);
      const errors = validar(body);
      if (Object.keys(errors).length > 0) return erro400(errors);
      const nova = montar(alvo, body, '2026-12-16T13:00:00Z');
      lista = lista.map((o) => (o.id === id ? nova : o));
      return HttpResponse.json(nova);
    }),
    http.delete(`${API}/pipeline/:id`, ({ params, request }) => {
      registrar(request);
      const id = String(params.id);
      api.deletes.push(id);
      if (!lista.some((o) => o.id === id)) return erroJson(404);
      lista = lista.filter((o) => o.id !== id);
      return new HttpResponse(null, { status: 204 });
    }),
  ];
  return api;
}

/** Soma em centavos, para conferir os indicadores sem erro de ponto flutuante. */
export const somaCentavos = (valores: number[]) => valores.reduce((s, v) => s + centavos(v), 0) / 100;
