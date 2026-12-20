import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { kpis, kpisApi, OBRA_ID, ROTA_KPIS, ROTULO_FORMULAS } from '@/test/kpis';
import { API, server } from '@/test/server';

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

describe('KPIs - estados', () => {
  it('carregando: mostra o esqueleto com o título e nenhum valor até a resposta chegar', async () => {
    let liberar: () => void = () => {};
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras/:obraId/kpis`, async () => {
        await portao;
        return HttpResponse.json(kpis());
      }),
    );
    renderApp(ROTA_KPIS, 'Admin');

    expect(await screen.findByText('Carregando KPIs…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'KPIs' })).toBeInTheDocument();
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();
    expect(screen.queryByText('n/d')).not.toBeInTheDocument();

    liberar();
    expect(await screen.findByText(ROTULO_FORMULAS)).toBeInTheDocument();
    expect(screen.queryByText('Carregando KPIs…')).not.toBeInTheDocument();
  });

  it('403 do backend mostra a mensagem de permissão, sem dados nem código de suporte', async () => {
    server.use(http.get(`${API}/obras/:obraId/kpis`, () => new HttpResponse(null, { status: 403 })));
    renderApp(ROTA_KPIS, 'Admin');

    expect(await screen.findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(screen.queryByText(/Código para o suporte/)).not.toBeInTheDocument();
    expect(screen.queryByText('Custo real (AC)')).not.toBeInTheDocument();
  });

  it('404 (obra inexistente) mostra "Não encontrado." e nenhum KPI', async () => {
    server.use(http.get(`${API}/obras/:obraId/kpis`, () => new HttpResponse(null, { status: 404 })));
    renderApp(ROTA_KPIS, 'Master');

    expect(await screen.findByText('Não encontrado.')).toBeInTheDocument();
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();
  });

  it('500 sem corpo útil ainda mostra erro com "Tentar novamente"', async () => {
    server.use(
      http.get(`${API}/obras/:obraId/kpis`, () => HttpResponse.json({ message: 'Erro interno' }, { status: 500 })),
    );
    renderApp(ROTA_KPIS, 'Admin');

    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(screen.queryByText('Custo real (AC)')).not.toBeInTheDocument();
  });

  it('"Tentar novamente" refaz a chamada e mostra os KPIs quando o backend se recupera', async () => {
    let chamada = 0;
    server.use(
      http.get(`${API}/obras/:obraId/kpis`, () => {
        chamada += 1;
        return chamada === 1
          ? HttpResponse.json({ requestId: 'req-kpis-9', message: 'Erro interno' }, { status: 500 })
          : HttpResponse.json(kpis());
      }),
    );
    renderApp(ROTA_KPIS, 'Admin');

    await userEvent.click(await screen.findByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText(ROTULO_FORMULAS)).toBeInTheDocument();
    expect(screen.queryByText(/Código para o suporte/)).not.toBeInTheDocument();
    expect(chamada).toBe(2);
  });

  it('a tela só chama o endpoint de KPIs da obra da rota (nenhum outro endpoint de obra)', async () => {
    const api = kpisApi();
    server.use(...api.handlers);
    renderApp(ROTA_KPIS, 'Admin');
    await screen.findByText(ROTULO_FORMULAS);

    expect(api.chamadas).toBe(1);
    expect(new Set(caminhos.filter((p) => p.startsWith('/obras/')))).toEqual(new Set([`/obras/${OBRA_ID}/kpis`]));
  });

  it('deslogado vai ao login e nenhuma chamada de obra é feita', async () => {
    const api = kpisApi();
    server.use(...api.handlers);
    renderApp(ROTA_KPIS);

    expect(await screen.findByRole('button', { name: /entrar/i })).toBeInTheDocument();
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
    expect(caminhos.filter((p) => p.startsWith('/obras/'))).toEqual([]);
  });
});
