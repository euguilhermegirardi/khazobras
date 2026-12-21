import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DashboardResponse } from '@/interfaces/dashboard';
import type { EtapaCronograma } from '@/interfaces/etapa';
import { renderApp } from '@/test/helpers';
import { kpisApi } from '@/test/kpis';
import { API, server } from '@/test/server';

/**
 * Regra 7 do CLAUDE.md: o cliente nunca vê custo real, valor agregado (EV) nem CPI. Aqui garantimos, do lado do front,
 * que nenhuma tela do cliente chama `/kpis` (nem outro endpoint de admin) e que nada disso é exibido.
 */
const OBRA_ID = '22222222-2222-2222-2222-222222222222';

const dashboardCliente = (): DashboardResponse => ({
  obra: {
    id: OBRA_ID,
    nome: 'Residencial Aurora',
    dataInicio: '2025-10-06',
    dataPrevisaoTermino: '2026-12-31',
    status: 'EmAndamento',
    clienteNome: null,
  },
  avancoFisicoPercentual: 58.5,
  prazo: { diasRestantes: 72, dataPrevisaoTermino: '2026-12-31' },
  valores: { valorContratado: 500000, valorMedidoAcumulado: 300000, valorRestante: 200000, totalPago: 123456.78 },
  avancoPorEtapa: [
    {
      etapaId: 'e1',
      nome: 'Fundações',
      ordem: 1,
      percentualConcluido: 100,
      status: 'concluida',
      dataInicioPrevista: '2026-03-01',
      dataFimPrevista: '2026-04-30',
    },
  ],
  medidoPorMes: [{ competencia: '2025-11-01', valorMedido: 28500, valorMedidoAcumulado: 28500 }],
});

const etapaCliente = (): EtapaCronograma => ({
  id: 'e1',
  obraId: OBRA_ID,
  nome: 'Fundação',
  ordem: 1,
  percentualPeso: 10,
  dataInicioPrevista: '2026-03-01',
  dataFimPrevista: '2026-04-30',
  dataInicioReal: '2026-03-02',
  dataFimReal: null,
  status: 'em_andamento',
  percentualConcluido: 40,
  createdAt: '2026-01-10T12:00:00Z',
});

let caminhos: string[] = [];
const registrar = ({ request }: { request: Request }) => {
  caminhos.push(new URL(request.url).pathname);
};

beforeEach(() => {
  caminhos = [];
  server.events.on('request:start', registrar);
});
afterEach(() => {
  server.events.removeListener('request:start', registrar);
});

const nenhumaChamadaDeAdmin = () => {
  expect(caminhos.filter((p) => /kpis|rentabilidade|dashboard-admin|curva-s|comparativo/i.test(p))).toEqual([]);
};

const nenhumTermoDeKpi = () => {
  expect(screen.queryByText(/custo real/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/valor agregado/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/\bEV\b/)).not.toBeInTheDocument();
  expect(screen.queryByText(/\bCPI\b/)).not.toBeInTheDocument();
  expect(screen.queryByText(/\bSPI\b/)).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /kpis/i })).not.toBeInTheDocument();
};

describe('Cliente nunca chama /kpis nem mostra custo real, EV ou CPI', () => {
  it('dashboard do cliente: só /dashboard, sem custo real, EV, CPI nem item KPIs', async () => {
    server.use(http.get(`${API}/obras/${OBRA_ID}/dashboard`, () => HttpResponse.json(dashboardCliente())));
    renderApp(`/cliente/obras/${OBRA_ID}`, 'Client');
    await screen.findByRole('heading', { name: 'Residencial Aurora' });

    nenhumaChamadaDeAdmin();
    expect(new Set(caminhos.filter((p) => p.startsWith('/obras/')))).toEqual(new Set([`/obras/${OBRA_ID}/dashboard`]));
    nenhumTermoDeKpi();
  });

  it('cronograma do cliente: só /etapas, sem custo real, EV, CPI nem item KPIs', async () => {
    server.use(http.get(`${API}/obras/${OBRA_ID}/etapas`, () => HttpResponse.json([etapaCliente()])));
    renderApp(`/cliente/obras/${OBRA_ID}/cronograma`, 'Client');
    await screen.findByRole('heading', { level: 1, name: 'Cronograma' });
    await screen.findByText('Fundação');

    nenhumaChamadaDeAdmin();
    expect(new Set(caminhos.filter((p) => p.startsWith('/obras/')))).toEqual(new Set([`/obras/${OBRA_ID}/etapas`]));
    nenhumTermoDeKpi();
  });

  it('Client que digita /admin/obras/:id/kpis é barrado sem chamar a API', async () => {
    const api = kpisApi();
    server.use(...api.handlers);
    renderApp(`/admin/obras/${OBRA_ID}/kpis`, 'Client');
    await screen.findByRole('heading', { name: 'Sem permissão' });

    expect(api.chamadas).toBe(0);
    expect(caminhos.filter((p) => p.startsWith('/obras/'))).toEqual([]);
    nenhumTermoDeKpi();
  });

  it('/cliente/obras/:id/kpis não é uma rota: cai em "não encontrada" sem chamar a API', async () => {
    const api = kpisApi();
    server.use(...api.handlers);
    renderApp(`/cliente/obras/${OBRA_ID}/kpis`, 'Client');

    await screen.findByRole('heading', { name: /não encontrad/i });
    expect(api.chamadas).toBe(0);
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();
  });

  it('nenhum arquivo fora do módulo KPIs, da rota e do menu admin cita /kpis, os tipos ou o módulo', () => {
    const fontes = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}', '!/src/test/**'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const permitidos = [
      '/src/modules/kpis/',
      '/src/interfaces/kpis.ts',
      '/src/routes/AppRoutes.tsx',
      '/src/layouts/navigation.ts',
    ];
    const infratores = Object.entries(fontes)
      .filter(([caminho]) => !permitidos.some((p) => caminho.startsWith(p)))
      .filter(([, conteudo]) => /interfaces\/kpis|modules\/kpis|obras\/[^\n]*\/kpis|KpisResponse/.test(conteudo))
      .map(([caminho]) => caminho);

    expect(Object.keys(fontes).length).toBeGreaterThan(50);
    expect(infratores).toEqual([]);
  });

  it('só os módulos de admin (KPIs, Rentabilidade, Dashboard admin) citam valor agregado, custo real acumulado, CPI ou SPI', () => {
    const fontes = import.meta.glob<string>(['/src/modules/**/*.{ts,tsx}'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const adminComCusto = ['/src/modules/kpis/', '/src/modules/rentabilidade/', '/src/modules/dashboard-admin/'];
    const infratores = Object.entries(fontes)
      .filter(([caminho]) => !/\.test\.tsx?$/.test(caminho))
      .filter(([caminho]) => !adminComCusto.some((p) => caminho.startsWith(p)))
      .filter(([, conteudo]) => /custoRealAcumulado|valorAgregado|\bcpi\b|\bspi\b/i.test(conteudo))
      .map(([caminho]) => caminho);

    expect(Object.keys(fontes).length).toBeGreaterThan(30);
    expect(infratores).toEqual([]);
  });

  it('a rota de KPIs só existe sob /admin e uma única vez (AppRoutes)', () => {
    const fontes = import.meta.glob<string>('/src/routes/AppRoutes.tsx', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const rotas = Object.values(fontes)[0] ?? '';
    const linhas = rotas.split('\n').filter((l) => /path=.*kpis/i.test(l));

    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toContain('/admin/obras/:obraId/kpis');
    expect(rotas).not.toMatch(/\/cliente\/[^"']*kpis/i);
  });
});
