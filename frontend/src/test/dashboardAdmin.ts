import { http, HttpResponse } from 'msw';
import type {
  ComparativoObra,
  ComparativoResponse,
  DashboardAdminResponse,
  EtapaAdmin,
} from '@/interfaces/dashboardAdmin';
import { API } from './server';

/** Dados e handlers do Dashboard admin e do Comparativo (Admin/Master). Formato real do backend (backend/docs/API.md). */
export const OBRA_ID = '770e8400-e29b-41d4-a716-446655440000';
export const ROTA_DASHBOARD = `/admin/obras/${OBRA_ID}`;
export const ROTA_COMPARATIVO = '/admin/comparativo';

export const etapaAdmin = (over: Partial<EtapaAdmin> = {}): EtapaAdmin => ({
  etapaId: 'aa0e8400-e29b-41d4-a716-446655440000',
  nome: 'Fundação',
  ordem: 1,
  peso: 40,
  status: 'concluida',
  percentualConcluido: 100,
  percentualPlanejado: 100,
  dataInicioPrevista: '2026-02-01',
  dataFimPrevista: '2026-03-15',
  dataInicioReal: '2026-02-03',
  dataFimReal: '2026-03-20',
  atrasada: false,
  ...over,
});

export const dashboardAdmin = (over: Partial<DashboardAdminResponse> = {}): DashboardAdminResponse => ({
  obra: {
    id: OBRA_ID,
    nome: 'Residencial Aurora',
    dataInicio: '2026-01-10',
    dataPrevisaoTermino: '2026-12-31',
    status: 'EmAndamento',
    clienteNome: null,
  },
  valores: {
    valorContratado: 100000,
    valorMedido: 50000,
    valorAMedir: 50000,
    custoReal: 30000,
    valorAgregado: 70000,
    margemReais: 20000,
    margemPercentual: 40,
  },
  indicadores: { avancoReal: 70, avancoPlanejado: 50, spi: 1.4, cpi: 2.33, etapasSemDatas: 0 },
  prazo: {
    dataInicio: '2026-01-10',
    dataPrevisaoTermino: '2026-12-31',
    diasRestantes: 72,
    atrasoDias: 0,
    desvioProjetadoDias: 49,
  },
  custoPorCategoria: [
    { categoria: 'MaoDeObra', valor: 15000 },
    { categoria: 'Material', valor: 10000 },
    { categoria: 'Equipamento', valor: 5000 },
  ],
  serieMensal: [
    { competencia: '2026-07-01', custoReal: 25000, valorMedido: 0, custoRealAcumulado: 25000, valorMedidoAcumulado: 0 },
    {
      competencia: '2026-08-01',
      custoReal: 0,
      valorMedido: 30000,
      custoRealAcumulado: 25000,
      valorMedidoAcumulado: 30000,
    },
    {
      competencia: '2026-09-01',
      custoReal: 0,
      valorMedido: 0,
      custoRealAcumulado: 25000,
      valorMedidoAcumulado: 30000,
    },
    {
      competencia: '2026-10-01',
      custoReal: 5000,
      valorMedido: 20000,
      custoRealAcumulado: 30000,
      valorMedidoAcumulado: 50000,
    },
  ],
  etapas: [
    etapaAdmin(),
    etapaAdmin({
      etapaId: 'aa0e8400-e29b-41d4-a716-446655440001',
      nome: 'Estrutura',
      ordem: 2,
      peso: 60,
      status: 'em_andamento',
      percentualConcluido: 50,
      percentualPlanejado: 40,
      dataInicioPrevista: '2026-03-16',
      dataFimPrevista: '2026-12-30',
      dataInicioReal: '2026-03-21',
      dataFimReal: null,
    }),
  ],
  formulasProvisorias: true,
  rotuloFormulas: 'Fórmulas provisórias: SPI, CPI e margem ainda não foram confirmados com o engenheiro.',
  avisos: [],
  geradoEm: '2026-10-20T15:00:00+00:00',
  ...over,
});

/** Obra sem etapas, lançamentos nem medições: zeros, indicadores nulos, listas vazias, três categorias zeradas. */
export const dashboardAdminVazio = (): DashboardAdminResponse =>
  dashboardAdmin({
    valores: {
      valorContratado: 0,
      valorMedido: 0,
      valorAMedir: 0,
      custoReal: 0,
      valorAgregado: 0,
      margemReais: 0,
      margemPercentual: null,
    },
    indicadores: { avancoReal: 0, avancoPlanejado: 0, spi: null, cpi: null, etapasSemDatas: 0 },
    prazo: {
      dataInicio: null,
      dataPrevisaoTermino: null,
      diasRestantes: null,
      atrasoDias: 0,
      desvioProjetadoDias: null,
    },
    custoPorCategoria: [
      { categoria: 'MaoDeObra', valor: 0 },
      { categoria: 'Material', valor: 0 },
      { categoria: 'Equipamento', valor: 0 },
    ],
    serieMensal: [],
    etapas: [],
  });

export const comparativoObra = (over: Partial<ComparativoObra> = {}): ComparativoObra => ({
  obraId: OBRA_ID,
  nome: 'Residencial Aurora',
  status: 'EmAndamento',
  valorContratado: 100000,
  valorMedido: 50000,
  custoReal: 30000,
  margemPercentual: 40,
  avancoReal: 70,
  avancoPlanejado: 50,
  spi: 1.4,
  cpi: 2.33,
  diasRestantes: 72,
  ...over,
});

export const comparativo = (over: Partial<ComparativoResponse> = {}): ComparativoResponse => ({
  items: [
    comparativoObra(),
    comparativoObra({
      obraId: '770e8400-e29b-41d4-a716-446655440001',
      nome: 'Sobrado Bela Vista',
      status: 'Pausada',
      valorMedido: 0,
      custoReal: 0,
      margemPercentual: null,
      avancoReal: 0,
      avancoPlanejado: 0,
      spi: null,
      cpi: null,
      diasRestantes: null,
    }),
  ],
  truncado: false,
  limite: 200,
  formulasProvisorias: true,
  rotuloFormulas: 'Fórmulas provisórias: SPI, CPI e margem ainda não foram confirmados com o engenheiro.',
  geradoEm: '2026-10-20T15:00:00+00:00',
  ...over,
});

/** Handler do dashboard da obra; guarda o Authorization de cada chamada. */
export function dashboardAdminApi(resposta: DashboardAdminResponse = dashboardAdmin()) {
  const api = {
    autorizacoes: [] as string[],
    get chamadas() {
      return api.autorizacoes.length;
    },
    handlers: [
      http.get(`${API}/obras/:obraId/dashboard-admin`, ({ request }) => {
        api.autorizacoes.push(request.headers.get('authorization') ?? '');
        return HttpResponse.json(resposta);
      }),
    ],
  };
  return api;
}

/** Handler do comparativo; guarda a query de cada chamada (string vazia = sem filtro). */
export function comparativoApi(resposta: ComparativoResponse = comparativo()) {
  const api = {
    consultas: [] as string[],
    autorizacoes: [] as string[],
    get chamadas() {
      return api.consultas.length;
    },
    handlers: [
      http.get(`${API}/dashboard/comparativo`, ({ request }) => {
        api.consultas.push(new URL(request.url).search);
        api.autorizacoes.push(request.headers.get('authorization') ?? '');
        return HttpResponse.json(resposta);
      }),
    ],
  };
  return api;
}
