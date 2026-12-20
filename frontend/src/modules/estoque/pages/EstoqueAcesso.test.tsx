import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { estoqueApi, ITENS_TRES, OBRA_ID, ROTA } from '@/test/estoque';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });
const linksDaObra = () =>
  within(menu())
    .getAllByRole('link')
    .filter((a) => a.getAttribute('href')?.startsWith(`/admin/obras/${OBRA_ID}`))
    .map((a) => a.textContent?.trim());

/** Registra o módulo e conta cada chamada: Cliente e quem não tem sessão não podem fazer nenhuma. */
function apiContada() {
  const api = estoqueApi(ITENS_TRES);
  server.use(...api.handlers);
  return api;
}

describe('Estoque - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)(
    '%s entra, vê o título e o item "Estoque" ativo, antes de "Prestadores" no bloco da obra (11 itens)',
    async (role) => {
      apiContada();
      renderApp(ROTA, role);

      expect(await screen.findByRole('heading', { level: 1, name: 'Estoque' })).toBeInTheDocument();
      const link = within(menu()).getByRole('link', { name: 'Estoque' });
      expect(link).toHaveAttribute('href', ROTA);
      expect(link).toHaveAttribute('aria-current', 'page');

      const nomes = linksDaObra();
      expect(nomes).toHaveLength(13);
      expect(nomes.indexOf('Estoque')).toBe(nomes.indexOf('Prestadores') - 1);
      expect(nomes[nomes.length - 1]).toBe('Prestadores');
      expect(await screen.findByRole('table')).toBeInTheDocument();
    },
  );

  it('Admin e Master veem os botões de escrita (adicionar, movimentar, editar, remover)', async () => {
    for (const role of ['Admin', 'Master'] as const) {
      apiContada();
      const { unmount } = renderApp(ROTA, role);
      await screen.findByRole('table');
      expect(screen.getByRole('button', { name: 'Adicionar item' })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Registrar movimentação de / }).length).toBeGreaterThan(0);
      expect(screen.getAllByRole('button', { name: /^Editar / }).length).toBeGreaterThan(0);
      expect(screen.getAllByRole('button', { name: /^Remover / }).length).toBeGreaterThan(0);
      unmount();
      server.resetHandlers();
    }
  });

  it('Cliente que digita a URL vai para "Sem permissão", sem dados nem ações e nenhuma chamada à API', async () => {
    const api = apiContada();
    renderApp(ROTA, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Estoque' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Cimento CP-II')).not.toBeInTheDocument();
    expect(screen.queryByText('Itens em estoque')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Adicionar item|^Registrar|^Editar |^Remover / }),
    ).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('Cliente que tenta uma rota "de cliente" de estoque não vê nada nem chama a API', async () => {
    const api = apiContada();
    renderApp(`/cliente/obras/${OBRA_ID}/estoque`, 'Client');

    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Itens em estoque')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('sem sessão a rota leva ao login e nenhuma chamada é feita', async () => {
    const api = apiContada();
    renderApp(ROTA);

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('a visão do Cliente não tem item nem rota de Estoque (SPEC §5)', () => {
    const destinos = [CLIENT_NAV.hub.to, ...CLIENT_NAV.obra.map((i) => i.to), ...CLIENT_NAV.empresa.map((i) => i.to)];
    expect(destinos.some((to) => /estoque/i.test(to))).toBe(false);
    expect([CLIENT_NAV.hub.label, ...CLIENT_NAV.obra.map((i) => i.label)]).not.toContain('Estoque');
  });

  it('o item é o 12º do bloco da obra do admin, logo antes de Prestadores, sem restrição de papel', () => {
    const indice = ADMIN_NAV.obra.findIndex((i) => i.label === 'Estoque');
    expect(indice).toBe(11);
    expect(ADMIN_NAV.obra[indice]?.to).toBe('/admin/obras/:obraId/estoque');
    expect(ADMIN_NAV.obra[indice]?.roles).toBeUndefined();
    expect(ADMIN_NAV.obra[indice + 1]?.label).toBe('Prestadores');
    expect(ADMIN_NAV.obra).toHaveLength(13);
  });
});
