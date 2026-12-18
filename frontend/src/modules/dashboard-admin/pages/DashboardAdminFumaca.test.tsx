import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { comparativoApi, dashboardAdminApi, ROTA_COMPARATIVO, ROTA_DASHBOARD } from '@/test/dashboardAdmin';
import { server } from '@/test/server';

/** Fumaça do builder: a tela monta com o contrato real. A cobertura completa é do tester. */
describe('Dashboard admin e Comparativo - fumaça', () => {
  it('Admin vê os KPIs e o aviso de fórmulas provisórias no dashboard da obra', async () => {
    const api = dashboardAdminApi();
    server.use(...api.handlers);
    renderApp(ROTA_DASHBOARD, 'Admin');

    expect(await screen.findByRole('heading', { level: 1, name: 'Residencial Aurora' })).toBeInTheDocument();
    expect(await screen.findByText('SPI (prazo)')).toBeInTheDocument();
    expect(screen.getByText(/fórmulas provisórias/i)).toBeInTheDocument();
    expect(api.autorizacoes.every((a) => a.startsWith('Bearer '))).toBe(true);
  });

  it('Master vê o comparativo com uma linha por obra e "n/d" nos índices nulos', async () => {
    const api = comparativoApi();
    server.use(...api.handlers);
    renderApp(ROTA_COMPARATIVO, 'Master');

    expect(await screen.findByRole('heading', { level: 1, name: 'Comparativo entre obras' })).toBeInTheDocument();
    expect(await screen.findByText('Sobrado Bela Vista')).toBeInTheDocument();
    expect(screen.getAllByText('n/d').length).toBeGreaterThan(0);
  });

  it('Cliente é barrado no comparativo e nenhuma chamada é feita', async () => {
    const api = comparativoApi();
    server.use(...api.handlers);
    renderApp(ROTA_COMPARATIVO, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });
});
