import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { renderApp } from '@/test/helpers';
import { ACOES_QUATRO, OBRA_ID, proximasAcoesApi, ROTA } from '@/test/proximasAcoes';
import { server } from '@/test/server';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });
const linksDaObra = () =>
  within(menu())
    .getAllByRole('link')
    .filter((a) => a.getAttribute('href')?.startsWith(`/admin/obras/${OBRA_ID}`))
    .map((a) => a.textContent?.trim());

/** Registra o módulo e conta cada chamada: Cliente e quem não tem sessão não podem fazer nenhuma. */
function apiContada() {
  const api = proximasAcoesApi(ACOES_QUATRO);
  server.use(...api.handlers);
  return api;
}

describe('Próximas ações - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)(
    '%s entra, vê o título e o item "Próximas ações" ativo, logo depois do Dashboard (14 itens)',
    async (role) => {
      apiContada();
      renderApp(ROTA, role);

      expect(await screen.findByRole('heading', { level: 1, name: 'Próximas ações' })).toBeInTheDocument();
      const link = within(menu()).getByRole('link', { name: 'Próximas ações' });
      expect(link).toHaveAttribute('href', ROTA);
      expect(link).toHaveAttribute('aria-current', 'page');

      const nomes = linksDaObra();
      expect(nomes).toHaveLength(14);
      expect(nomes.indexOf('Próximas ações')).toBe(nomes.indexOf('Dashboard') + 1);
      expect(await screen.findByRole('table')).toBeInTheDocument();
    },
  );

  it('Admin e Master veem os botões de escrita (adicionar, editar, excluir) e o seletor de status', async () => {
    for (const role of ['Admin', 'Master'] as const) {
      apiContada();
      const { unmount } = renderApp(ROTA, role);
      await screen.findByRole('table');
      expect(screen.getByRole('button', { name: 'Adicionar ação' })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Editar / }).length).toBeGreaterThan(0);
      expect(screen.getAllByRole('button', { name: /^Excluir / }).length).toBeGreaterThan(0);
      expect(screen.getAllByLabelText(/^Status de /).length).toBe(ACOES_QUATRO.length);
      unmount();
      server.resetHandlers();
    }
  });

  it('Cliente que digita a URL vai para "Sem permissão", sem dados nem ações e nenhuma chamada à API', async () => {
    const api = apiContada();
    renderApp(ROTA, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Próximas ações' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Pedir cimento para a laje do 2º andar')).not.toBeInTheDocument();
    expect(screen.queryByText('Total de ações')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adicionar ação|^Editar |^Excluir / })).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('Cliente que tenta uma rota "de cliente" de próximas ações não vê nada nem chama a API', async () => {
    const api = apiContada();
    renderApp(`/cliente/obras/${OBRA_ID}/proximas-acoes`, 'Client');

    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Total de ações')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('Admin não entra numa rota "de cliente" de próximas ações e nenhuma chamada é feita', async () => {
    const api = apiContada();
    renderApp(`/cliente/obras/${OBRA_ID}/proximas-acoes`, 'Admin');

    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { name: 'Próximas ações' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('sem sessão a rota leva ao login e nenhuma chamada é feita', async () => {
    const api = apiContada();
    renderApp(ROTA);

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });
});

describe('Próximas ações - menus', () => {
  it('a visão do Cliente não tem item nem rota de Próximas ações (SPEC §5)', () => {
    const destinos = [CLIENT_NAV.hub.to, ...CLIENT_NAV.obra.map((i) => i.to), ...CLIENT_NAV.empresa.map((i) => i.to)];
    expect(destinos.some((to) => /proximas-acoes/i.test(to))).toBe(false);
    expect([CLIENT_NAV.hub.label, ...CLIENT_NAV.obra.map((i) => i.label)]).not.toContain('Próximas ações');
    expect(CLIENT_NAV.obra).toHaveLength(8);
  });

  it('o item é o 2º do bloco da obra do admin (SPEC §6 item 3, logo após o Dashboard), sem restrição de papel', () => {
    expect(ADMIN_NAV.obra[0]?.label).toBe('Dashboard');
    const item = ADMIN_NAV.obra[1];
    expect(item?.label).toBe('Próximas ações');
    expect(item?.to).toBe('/admin/obras/:obraId/proximas-acoes');
    expect(item?.roles).toBeUndefined();
    expect(ADMIN_NAV.obra).toHaveLength(14);
  });

  it('Estoque e Prestadores continuam no fim do bloco da obra', () => {
    const rotulos = ADMIN_NAV.obra.map((i) => i.label);
    expect(rotulos.slice(-2)).toEqual(['Estoque', 'Prestadores']);
  });
});
