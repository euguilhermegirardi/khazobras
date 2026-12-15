import { http, HttpResponse } from 'msw';
import type { Empresa, EmpresaRequest, EquipeMembro, EquipeRequest } from '@/interfaces/administracao';
import { API } from './server';

/** Dados e API simulada da tela Administração (Admin/Master). Formato real do backend (backend/docs/API.md). */
export const ROTA = '/admin/administracao';

export const EMPRESA_PREENCHIDA: Empresa = {
  nome: 'Khaz Engenharia',
  cnpjCpf: '12.345.678/0001-95',
  engenheiroResponsavel: 'Rafael Monteiro',
  crea: 'CREA-SP 0000000000',
  telefone: '(11) 4002-8922',
  email: 'contato@khaz.example.com',
  endereco: 'Rua das Flores, 100 - São Paulo/SP',
  updatedAt: '2026-12-10T12:00:00Z',
};

/** Empresa ainda não cadastrada: 200 com nome "" e updatedAt null (nunca 404). */
export const EMPRESA_VAZIA: Empresa = {
  nome: '',
  cnpjCpf: null,
  engenheiroResponsavel: null,
  crea: null,
  telefone: null,
  email: null,
  endereco: null,
  updatedAt: null,
};

export const ID_MEMBRO_1 = '30000000-0000-0000-0000-000000000001';
export const ID_MEMBRO_2 = '30000000-0000-0000-0000-000000000002';
export const ID_MEMBRO_3 = '30000000-0000-0000-0000-000000000003';

export const membro = (over: Partial<EquipeMembro> = {}): EquipeMembro => ({
  id: ID_MEMBRO_1,
  nome: 'João Silva',
  funcao: 'Pedreiro',
  contato: '11 90000-0000',
  valorDiaria: 200,
  status: 'Ativo',
  createdAt: '2026-12-14T10:00:00Z',
  updatedAt: '2026-12-14T10:00:00Z',
  ...over,
});

export const JOAO = membro();
export const MARIA = membro({
  id: ID_MEMBRO_2,
  nome: 'Maria Souza',
  funcao: null,
  contato: null,
  valorDiaria: null,
  status: 'Inativo',
});
export const PEDRO = membro({
  id: ID_MEMBRO_3,
  nome: 'Pedro Alves',
  funcao: 'Servente',
  contato: 'pedro@example.com',
  valorDiaria: 1234.5,
});
export const EQUIPE_TRES = [JOAO, MARIA, PEDRO];

/** GET /empresa e PUT /empresa em memória (o PUT devolve o registro salvo, como o backend). */
export function empresaApi(inicial: Empresa) {
  let atual = inicial;
  const api = {
    gets: 0,
    puts: [] as EmpresaRequest[],
    handlers: [
      http.get(`${API}/empresa`, () => {
        api.gets += 1;
        return HttpResponse.json(atual);
      }),
      http.put(`${API}/empresa`, async ({ request }) => {
        const body = (await request.json()) as EmpresaRequest;
        api.puts.push(body);
        atual = { ...body, updatedAt: '2026-12-14T12:00:00Z' };
        return HttpResponse.json(atual);
      }),
    ],
  };
  return api;
}

/** GET /empresa simples (para as telas em que a empresa não é o foco). */
export const empresaGet = (e: Empresa = EMPRESA_PREENCHIDA) => http.get(`${API}/empresa`, () => HttpResponse.json(e));

/** GET /equipe (array puro, sem paginação) com contador. */
export function equipeListaApi(inicial: EquipeMembro[]) {
  let lista = inicial;
  const api = {
    gets: 0,
    definir: (nova: EquipeMembro[]) => {
      lista = nova;
    },
    handler: http.get(`${API}/equipe`, () => {
      api.gets += 1;
      return HttpResponse.json(lista);
    }),
  };
  return api;
}

/** POST/PUT/DELETE /equipe em memória. Guarda os corpos recebidos; a lista reflete o que foi feito. */
export function equipeApi(inicial: EquipeMembro[]) {
  const lista = equipeListaApi(inicial);
  let atual = inicial;
  const api = {
    lista,
    posts: [] as EquipeRequest[],
    puts: [] as { id: string; body: EquipeRequest }[],
    deletes: [] as string[],
    handlers: [
      lista.handler,
      http.post(`${API}/equipe`, async ({ request }) => {
        const body = (await request.json()) as EquipeRequest;
        api.posts.push(body);
        const criado = membro({
          id: '30000000-0000-0000-0000-0000000000aa',
          nome: body.nome,
          funcao: body.funcao,
          contato: body.contato,
          valorDiaria: body.valorDiaria,
          status: body.status === 'ativo' ? 'Ativo' : 'Inativo',
        });
        atual = [...atual, criado];
        lista.definir(atual);
        return HttpResponse.json(criado, { status: 201, headers: { Location: `/equipe/${criado.id}` } });
      }),
      http.put(`${API}/equipe/:id`, async ({ params, request }) => {
        const body = (await request.json()) as EquipeRequest;
        const id = String(params.id);
        api.puts.push({ id, body });
        const alvo = atual.find((m) => m.id === id);
        if (!alvo) return HttpResponse.json({}, { status: 404 });
        const novo: EquipeMembro = {
          ...alvo,
          nome: body.nome,
          funcao: body.funcao,
          contato: body.contato,
          valorDiaria: body.valorDiaria,
          status: body.status === 'ativo' ? 'Ativo' : 'Inativo',
        };
        atual = atual.map((m) => (m.id === id ? novo : m));
        lista.definir(atual);
        return HttpResponse.json(novo);
      }),
      http.delete(`${API}/equipe/:id`, ({ params }) => {
        const id = String(params.id);
        api.deletes.push(id);
        if (!atual.some((m) => m.id === id)) return HttpResponse.json({}, { status: 404 });
        atual = atual.filter((m) => m.id !== id);
        lista.definir(atual);
        return new HttpResponse(null, { status: 204 });
      }),
    ],
  };
  return api;
}

/** POST /users/me/senha: guarda os corpos; responde pelo `resposta` (padrão 204). */
export function senhaApi(resposta: () => Response | Promise<Response> = () => new HttpResponse(null, { status: 204 })) {
  const api = {
    corpos: [] as Record<string, unknown>[],
    handler: http.post(`${API}/users/me/senha`, async ({ request }) => {
      api.corpos.push((await request.json()) as Record<string, unknown>);
      return resposta();
    }),
  };
  return api;
}

export const erroJson = (status: number, body: Record<string, unknown> = {}) => HttpResponse.json(body, { status });

/** Erro 500 do backend: traz o requestId para o suporte. */
export const erro500 = (requestId = 'req-adm-500') =>
  erroJson(500, { requestId, message: 'Erro interno. Informe o código ao suporte.' });
