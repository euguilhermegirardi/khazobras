import { http, HttpResponse } from 'msw';
import type { OpcoesAuditoria, RegistroAuditoria } from '@/interfaces/auditoria';
import { API } from './server';

/** Dados e API simulada da tela Histórico/Log (somente Master). Formato real do backend (backend/docs/API.md > Módulo Auditoria). */
export const ROTA = '/admin/historico';

export const ID_MARIA = 'a0000000-0000-0000-0000-000000000001';
export const ID_JOAO = 'a0000000-0000-0000-0000-000000000003';
export const ID_REMOVIDO = 'a0000000-0000-0000-0000-0000000000ff';

export const registro = (over: Partial<RegistroAuditoria> = {}): RegistroAuditoria => ({
  id: 'c0000000-0000-0000-0000-000000000001',
  userId: ID_MARIA,
  usuarioNome: 'Maria Souza',
  usuarioEmail: 'maria.souza@example.com',
  acao: 'contrato_criado',
  entidade: 'contrato',
  entidadeId: 'b0000000-0000-0000-0000-000000000005',
  detalhes: { obraId: 'd0000000-0000-0000-0000-000000000001', numero: 'CT-01', valorContratado: 150000.5 },
  createdAt: '2026-12-16T14:32:00Z',
  ...over,
});

/** Ação do sistema (sem autor): `userId` nulo. */
export const DO_SISTEMA = registro({
  id: 'c0000000-0000-0000-0000-000000000002',
  userId: null,
  usuarioNome: null,
  usuarioEmail: null,
  acao: 'empresa_atualizada',
  entidade: 'empresa',
  entidadeId: null,
  detalhes: { primeiraGravacao: true },
  createdAt: '2026-12-16T11:05:00Z',
});

/** `userId` preenchido e nome nulo: o LEFT JOIN não achou o usuário. */
export const DE_REMOVIDO = registro({
  id: 'c0000000-0000-0000-0000-000000000003',
  userId: ID_REMOVIDO,
  usuarioNome: null,
  usuarioEmail: null,
  acao: 'medicao_aprovada',
  entidade: 'medicao',
  detalhes: { statusAnterior: 'pending_approval', statusNovo: 'approved' },
  createdAt: '2026-12-15T21:40:00Z',
});

export const OPCOES: OpcoesAuditoria = {
  acoes: ['contrato_criado', 'empresa_atualizada', 'medicao_aprovada', 'obra_criada', 'usuario_criado'],
  entidades: ['contrato', 'empresa', 'medicao', 'obra', 'user'],
};

export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });

/** Erro 500 do backend: traz o requestId para o suporte. */
export const erro500 = (requestId = 'req-auditoria-500') =>
  erroJson(500, { requestId, message: 'Erro interno. Informe o código ao suporte.' });

/** Corpo 400 do backend (ProblemDetails de validação, campos em minúsculas como em `errors.busca`, `errors.paginacao`). */
export const erro400 = (errors: Record<string, string[]>) =>
  erroJson(400, {
    type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
    title: 'One or more validation errors occurred.',
    status: 400,
    errors,
  });

/** N registros, do mais recente para o mais antigo (um por hora), ids crescentes no número. */
export const gerar = (n: number, base: Partial<RegistroAuditoria> = {}): RegistroAuditoria[] =>
  Array.from({ length: n }, (_, i) =>
    registro({
      id: `c0000000-0000-0000-0000-${String(1000 + i).padStart(12, '0')}`,
      createdAt: new Date(Date.UTC(2026, 11, 16, 12, 0, 0) - i * 3600_000).toISOString().replace('.000Z', 'Z'),
      acao: 'obra_criada',
      entidade: 'obra',
      detalhes: null,
      ...base,
    }),
  );

const dia = (iso: string) => iso.slice(0, 10);

/**
 * API de auditoria em memória, com as regras do backend: `pageIndex` base zero, `pageSize` (1..100, padrão 20),
 * `acao`/`entidade` por igualdade exata, `de`/`ate` inclusivos por dia em UTC, `busca` literal sem caixa em ação,
 * entidade, nome e e-mail do autor; envelope `{ totalItems, pageIndex, pageSize, items }`. Guarda a query BRUTA de
 * cada chamada, o Authorization, qualquer escrita (não existe nenhuma) e permite portão e falha forçada.
 */
export function auditoriaApi(inicial: RegistroAuditoria[], opcoes: OpcoesAuditoria = OPCOES) {
  let lista = inicial.map((r) => ({ ...r }));
  let portao: Promise<void> | null = null;

  const api = {
    /** `?query` bruta de cada GET /auditoria (nada decodificado). */
    consultas: [] as string[],
    /** `performance.now()` em que cada GET /auditoria chegou (para provar o debounce). */
    momentos: [] as number[],
    /** Caminho + query de TODA chamada (inclui /opcoes). */
    caminhos: [] as string[],
    autorizacoes: [] as string[],
    /** Qualquer POST/PUT/PATCH/DELETE no módulo (a tela é somente leitura: deve ficar vazio). */
    escritas: [] as string[],
    /** Quantas vezes /auditoria/opcoes foi chamada. */
    opcoesChamadas: 0,
    /** Se definida, a listagem responde com isso em vez dos dados (uma resposta por chamada, enquanto não for limpa). */
    forcarLista: null as (() => Response) | null,
    forcarOpcoes: null as (() => Response) | null,
    get gets() {
      return api.consultas.length;
    },
    get chamadas() {
      return api.caminhos.length;
    },
    definir: (novos: RegistroAuditoria[]) => {
      lista = novos.map((r) => ({ ...r }));
    },
    /** Segura as próximas respostas da listagem até chamar a função devolvida. */
    segurar: () => {
      let liberar!: () => void;
      portao = new Promise<void>((resolve) => {
        liberar = resolve;
      });
      return () => {
        portao = null;
        liberar();
      };
    },
    /** Parâmetros de uma consulta registrada, já separados. */
    params: (i: number) => new URLSearchParams(api.consultas[i] ?? ''),
    ultima: () => api.params(api.consultas.length - 1),
    handlers: [] as ReturnType<typeof http.get>[],
  };

  const registrar = (request: Request) => {
    const url = new URL(request.url);
    api.caminhos.push(`${url.pathname}${url.search}`);
    api.autorizacoes.push(request.headers.get('authorization') ?? '');
    return url;
  };

  const registrarEscrita = ({ request }: { request: Request }) => {
    const url = registrar(request);
    api.escritas.push(`${request.method} ${url.pathname}`);
    return erroJson(405);
  };

  api.handlers = [
    http.get(`${API}/auditoria/opcoes`, ({ request }) => {
      registrar(request);
      api.opcoesChamadas += 1;
      if (api.forcarOpcoes) return api.forcarOpcoes();
      return HttpResponse.json(opcoes);
    }),
    http.get(`${API}/auditoria`, async ({ request }) => {
      const url = registrar(request);
      api.consultas.push(url.search);
      api.momentos.push(performance.now());
      const espera = portao;
      if (espera) await espera;
      if (api.forcarLista) return api.forcarLista();

      const pageIndex = Number(url.searchParams.get('pageIndex') ?? '0');
      const pageSize = Number(url.searchParams.get('pageSize') ?? '20');
      if (
        !Number.isInteger(pageIndex) ||
        !Number.isInteger(pageSize) ||
        pageIndex < 0 ||
        pageSize < 1 ||
        pageSize > 100
      )
        return erro400({ paginacao: ['pageIndex deve ser >= 0 e pageSize entre 1 e 100.'] });

      const acao = (url.searchParams.get('acao') ?? '').trim();
      const entidade = (url.searchParams.get('entidade') ?? '').trim();
      const de = url.searchParams.get('de') ?? '';
      const ate = url.searchParams.get('ate') ?? '';
      const busca = (url.searchParams.get('busca') ?? '').trim().toLowerCase();

      const filtrada = lista
        .filter((r) => acao === '' || r.acao === acao)
        .filter((r) => entidade === '' || r.entidade === entidade)
        .filter((r) => de === '' || dia(r.createdAt) >= de)
        .filter((r) => ate === '' || dia(r.createdAt) <= ate)
        .filter(
          (r) =>
            busca === '' ||
            [r.acao, r.entidade, r.usuarioNome ?? '', r.usuarioEmail ?? ''].some((t) =>
              t.toLowerCase().includes(busca),
            ),
        );
      return HttpResponse.json({
        totalItems: filtrada.length,
        pageIndex,
        pageSize,
        items: filtrada.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize),
      });
    }),
    http.post(`${API}/auditoria`, registrarEscrita),
    http.put(`${API}/auditoria`, registrarEscrita),
    http.patch(`${API}/auditoria`, registrarEscrita),
    http.delete(`${API}/auditoria`, registrarEscrita),
    http.post(`${API}/auditoria/*`, registrarEscrita),
    http.put(`${API}/auditoria/*`, registrarEscrita),
    http.patch(`${API}/auditoria/*`, registrarEscrita),
    http.delete(`${API}/auditoria/*`, registrarEscrita),
  ];
  return api;
}

/** Texto `dd/MM/yyyy HH:mm` no fuso do navegador, montado à mão (independe de `Intl`). */
export const dataLocal = (iso: string): string => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
