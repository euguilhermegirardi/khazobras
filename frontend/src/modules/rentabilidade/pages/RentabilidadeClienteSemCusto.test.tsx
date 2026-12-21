import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DashboardResponse } from '@/interfaces/dashboard';
import type { EtapaCronograma } from '@/interfaces/etapa';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

/**
 * Regra 7 do CLAUDE.md: o cliente nunca vê custo real nem margem. Aqui garantimos, do lado do front, que nenhuma tela
 * do cliente chama `/rentabilidade` (nem qualquer endpoint de admin) e que nada de custo/margem é exibido.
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

const nenhumaChamadaDeCusto = () => {
  expect(caminhos.filter((p) => /rentabilidade|dashboard-admin|curva-s|comparativo/i.test(p))).toEqual([]);
};

describe('Cliente nunca chama /rentabilidade nem mostra custo ou margem', () => {
  it('dashboard do cliente: só /dashboard (e o sino de notificações), sem custo real, margem nem Rentabilidade', async () => {
    server.use(http.get(`${API}/obras/${OBRA_ID}/dashboard`, () => HttpResponse.json(dashboardCliente())));
    renderApp(`/cliente/obras/${OBRA_ID}`, 'Client');
    await screen.findByRole('heading', { name: 'Residencial Aurora' });

    nenhumaChamadaDeCusto();
    expect(new Set(caminhos.filter((p) => p.startsWith('/obras/')))).toEqual(new Set([`/obras/${OBRA_ID}/dashboard`]));
    expect(screen.queryByText(/custo real/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/margem/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /rentabilidade/i })).not.toBeInTheDocument();
  });

  it('cronograma do cliente: só /etapas, sem custo real, margem nem Rentabilidade no menu', async () => {
    server.use(http.get(`${API}/obras/${OBRA_ID}/etapas`, () => HttpResponse.json([etapaCliente()])));
    renderApp(`/cliente/obras/${OBRA_ID}/cronograma`, 'Client');
    await screen.findByRole('heading', { level: 1, name: 'Cronograma' });
    await screen.findByText('Fundação');

    nenhumaChamadaDeCusto();
    expect(new Set(caminhos.filter((p) => p.startsWith('/obras/')))).toEqual(new Set([`/obras/${OBRA_ID}/etapas`]));
    expect(screen.queryByText(/custo real/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/margem/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /rentabilidade/i })).not.toBeInTheDocument();
  });

  it('Client que tenta a URL do admin (/admin/obras/:id/rentabilidade) é barrado sem chamar a API', async () => {
    renderApp(`/admin/obras/${OBRA_ID}/rentabilidade`, 'Client');
    await screen.findByRole('heading', { name: 'Sem permissão' });

    expect(caminhos.filter((p) => p.startsWith('/obras/'))).toEqual([]);
    expect(screen.queryByRole('link', { name: /rentabilidade/i })).not.toBeInTheDocument();
  });

  it('nenhum arquivo fora do módulo Rentabilidade, da rota e do menu admin menciona a rentabilidade (módulos do cliente não importam nem chamam)', () => {
    const fontes = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}', '!/src/test/**'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const permitidos = [
      '/src/modules/rentabilidade/',
      '/src/interfaces/rentabilidade.ts',
      '/src/routes/AppRoutes.tsx',
      '/src/layouts/navigation.ts',
    ];
    const infratores = Object.entries(fontes)
      .filter(([caminho]) => !permitidos.some((p) => caminho.startsWith(p)))
      .filter(([, conteudo]) => /rentabilidade/i.test(conteudo))
      .map(([caminho]) => caminho);

    expect(Object.keys(fontes).length).toBeGreaterThan(50);
    expect(infratores).toEqual([]);
  });

  it('o item de Rentabilidade só existe em rotas de admin, nunca sob /cliente (AppRoutes)', () => {
    const fontes = import.meta.glob<string>('/src/routes/AppRoutes.tsx', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const rotas = Object.values(fontes)[0] ?? '';
    const linhas = rotas.split('\n').filter((l) => /path=.*rentabilidade/i.test(l));

    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toContain('/admin/obras/:obraId/rentabilidade');
    expect(rotas).not.toMatch(/\/cliente\/[^"']*rentabilidade/i);
  });
});
