import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { comparativoApi, dashboardAdminApi, ROTA_COMPARATIVO, ROTA_DASHBOARD } from '@/test/dashboardAdmin';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

describe('Dashboard admin - itens do menu', () => {
  it('"Comparativo entre obras" é o primeiro item da empresa (SPEC §6), sem restrição de papel', () => {
    const indice = ADMIN_NAV.empresa.findIndex((i) => i.label === 'Comparativo entre obras');

    expect(indice).toBe(0);
    expect(ADMIN_NAV.empresa[indice]?.to).toBe('/admin/comparativo');
    expect(ADMIN_NAV.empresa[indice]?.roles).toBeUndefined();
    expect(ADMIN_NAV.empresa[indice + 1]?.label).toBe('Fornecedores');
  });

  it('a ordem da empresa segue o SPEC §6', () => {
    expect(ADMIN_NAV.empresa.map((i) => i.label)).toEqual([
      'Comparativo entre obras',
      'Fornecedores',
      'Pipeline',
      'Gestão de usuários',
      'Administração',
      'Histórico',
    ]);
  });

  it('o item "Dashboard" da obra aponta para a rota do dashboard admin', () => {
    const item = ADMIN_NAV.obra.find((i) => i.label === 'Dashboard');

    expect(item?.to).toBe('/admin/obras/:obraId');
    expect(item?.end).toBe(true);
  });

  it('o menu do cliente não tem o comparativo', () => {
    expect(CLIENT_NAV.empresa).toEqual([]);
    expect(CLIENT_NAV.obra.some((i) => i.to.includes('comparativo'))).toBe(false);
  });

  it.each(['Admin', 'Master'] as const)('%s vê o item na sidebar, ativo na rota do comparativo', async (role) => {
    server.use(...comparativoApi().handlers);
    renderApp(ROTA_COMPARATIVO, role);

    const nav = await screen.findByRole('navigation', { name: 'Navegação principal' });
    const link = within(nav).getByRole('link', { name: 'Comparativo entre obras' });
    expect(link).toHaveAttribute('href', '/admin/comparativo');
    expect(link).toHaveAttribute('aria-current', 'page');
  });

  it('na tela da obra, "Dashboard" é o item ativo e "Comparativo entre obras" não', async () => {
    server.use(...dashboardAdminApi().handlers);
    renderApp(ROTA_DASHBOARD, 'Admin');

    const nav = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Comparativo entre obras' })).not.toHaveAttribute('aria-current');
  });

  it('o cliente barrado não vê o item do comparativo no menu', async () => {
    renderApp(ROTA_COMPARATIVO, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Comparativo entre obras' })).not.toBeInTheDocument();
  });
});
