import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { EtapaCronograma } from '@/interfaces/etapa';
import {
  curvaS,
  curvaSApi,
  curvaSVazia,
  OBRA_ID_CURVA,
  ROTA_CRONOGRAMA_ADMIN,
  ROTA_CRONOGRAMA_CLIENTE,
  ROTULO_FORMULAS,
} from '@/test/curvaS';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const etapas = (): EtapaCronograma[] => [
  {
    id: 'e1',
    obraId: OBRA_ID_CURVA,
    nome: 'Fundação',
    ordem: 1,
    percentualPeso: 10,
    dataInicioPrevista: '2026-02-01',
    dataFimPrevista: '2026-11-01',
    dataInicioReal: null,
    dataFimReal: null,
    status: 'em_andamento',
    percentualConcluido: 40,
    createdAt: '2026-01-10T12:00:00Z',
  },
];

/** Registra etapas + Curva S e conta as chamadas de cada uma. */
function api(resposta = curvaS()) {
  const curva = curvaSApi(resposta);
  const etapasApi = { chamadas: 0 };
  server.use(
    ...curva.handlers,
    http.get(`${API}/obras/${OBRA_ID_CURVA}/etapas`, () => {
      etapasApi.chamadas += 1;
      return HttpResponse.json(etapas());
    }),
  );
  return { curva, etapas: etapasApi };
}

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });

describe('Cronograma do admin com Curva S', () => {
  it.each(['Admin', 'Master'] as const)('%s vê o cronograma, o card Curva S, os KPIs e os avisos', async (role) => {
    api(curvaS({ etapasSemDatas: 1, avisos: ['Uma etapa ficou fora da curva.'] }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, role);

    expect(await screen.findByRole('heading', { level: 1, name: 'Cronograma' })).toBeInTheDocument();
    expect(await screen.findByText('Curva S')).toBeInTheDocument();
    expect(await screen.findByText('Planejado hoje')).toBeInTheDocument();
    expect(screen.getByText('50,0%')).toBeInTheDocument();
    expect(screen.getByText('70,0%')).toBeInTheDocument();
    expect(screen.getByText('+20,0 p.p.')).toBeInTheDocument();
    expect(screen.getByText(ROTULO_FORMULAS)).toBeInTheDocument();
    expect(screen.getByText(/Uma etapa ficou fora da curva\..*1 etapa sem datas/)).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Linha do tempo das etapas' })).toBeInTheDocument();
  });

  it('desvio negativo e valores nulos: "n/d" quando não há base', async () => {
    api(curvaS({ avancoPlanejado: null, desvioPontos: null }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await screen.findByText('Planejado hoje');
    expect(screen.getAllByText('n/d')).toHaveLength(2);
  });

  it('aba Tabela mostra os pontos da série em texto', async () => {
    api();
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await userEvent.click(await screen.findByRole('tab', { name: 'Tabela' }));
    const tabela = await screen.findByRole('table', { name: 'Avanço planejado e real estimado por data' });
    expect(within(tabela).getByText('Fev/26')).toBeInTheDocument();
    expect(within(tabela).getByText('20/10/2026')).toBeInTheDocument();
    expect(within(tabela).getAllByText('n/d').length).toBeGreaterThan(0);
  });

  it('obra sem etapas com datas mostra o vazio da curva', async () => {
    api(curvaSVazia());
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText('Sem etapas com datas para montar a curva')).toBeInTheDocument();
  });

  it('erro da Curva S mostra o código do suporte no card e não derruba a linha do tempo', async () => {
    server.use(
      http.get(`${API}/obras/${OBRA_ID_CURVA}/curva-s`, () =>
        HttpResponse.json({ requestId: 'req-curva-1', message: 'Erro interno' }, { status: 500 }),
      ),
      http.get(`${API}/obras/${OBRA_ID_CURVA}/etapas`, () => HttpResponse.json(etapas())),
    );
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText(/req-curva-1/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Linha do tempo das etapas' })).toBeInTheDocument();
  });

  it('sidebar: "Cronograma" entre "Próximas ações" e "Gantt editável", ativo na rota', async () => {
    api();
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await screen.findByText('Planejado hoje');
    const nomes = within(menu())
      .getAllByRole('link')
      .filter((a) => a.getAttribute('href')?.startsWith(`/admin/obras/${OBRA_ID_CURVA}`))
      .map((a) => a.textContent?.trim());
    const i = nomes.indexOf('Cronograma');
    expect(nomes[i - 1]).toBe('Próximas ações');
    expect(nomes[i + 1]).toBe('Gantt editável');
    expect(within(menu()).getByRole('link', { name: 'Cronograma' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('Cronograma: quem não pode ver a Curva S', () => {
  it('o cliente vê o cronograma sem chamar /curva-s e sem nenhum texto "Curva S"', async () => {
    const { curva, etapas: etapasApi } = api();
    renderApp(ROTA_CRONOGRAMA_CLIENTE, 'Client');

    expect(await screen.findByRole('region', { name: 'Linha do tempo das etapas' })).toBeInTheDocument();
    expect(etapasApi.chamadas).toBe(1);
    expect(curva.chamadas).toBe(0);
    expect(screen.queryByText(/curva s/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Planejado hoje')).not.toBeInTheDocument();
    expect(within(menu()).queryByRole('link', { name: 'Gantt editável' })).not.toBeInTheDocument();
  });

  it('o cliente na rota do admin cai em "Sem permissão" sem chamar a API', async () => {
    const { curva, etapas: etapasApi } = api();
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(curva.chamadas).toBe(0);
    expect(etapasApi.chamadas).toBe(0);
  });
});
