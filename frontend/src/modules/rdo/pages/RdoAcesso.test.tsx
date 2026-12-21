import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { renderApp } from '@/test/helpers';
import { OBRA_ID, RDOS_TRES, rdoApi, ROTA } from '@/test/rdo';
import { server } from '@/test/server';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });
const linksDaObra = () =>
  within(menu())
    .getAllByRole('link')
    .filter((a) => a.getAttribute('href')?.startsWith(`/admin/obras/${OBRA_ID}`))
    .map((a) => a.textContent?.trim());

/** Registra o módulo e conta cada chamada: Cliente e quem não tem sessão não podem fazer nenhuma. */
function apiContada() {
  const api = rdoApi(RDOS_TRES);
  server.use(...api.handlers);
  return api;
}

describe('RDO - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)(
    '%s entra, vê o título e o item "RDO" ativo, entre "Gantt editável" e "Medições" (16 itens)',
    async (role) => {
      apiContada();
      renderApp(ROTA, role);

      expect(await screen.findByRole('heading', { level: 1, name: 'RDO — diário de obra' })).toBeInTheDocument();
      const link = within(menu()).getByRole('link', { name: 'RDO' });
      expect(link).toHaveAttribute('href', ROTA);
      expect(link).toHaveAttribute('aria-current', 'page');

      const nomes = linksDaObra();
      expect(nomes).toHaveLength(16);
      const i = nomes.indexOf('RDO');
      expect(nomes[i - 1]).toBe('Gantt editável');
      expect(nomes[i + 1]).toBe('Medições');
      expect(await screen.findByRole('table')).toBeInTheDocument();
    },
  );

  it('Admin e Master veem os botões de escrita (Novo RDO, Editar, Remover)', async () => {
    for (const role of ['Admin', 'Master'] as const) {
      apiContada();
      const { unmount } = renderApp(ROTA, role);
      await screen.findByRole('table');
      expect(screen.getByRole('button', { name: 'Novo RDO' })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Editar RDO/ }).length).toBeGreaterThan(0);
      expect(screen.getAllByRole('button', { name: /^Remover RDO/ }).length).toBeGreaterThan(0);
      unmount();
      server.resetHandlers();
    }
  });

  it('Cliente que digita a URL vai para "Sem permissão", sem dados nem ações e nenhuma chamada à API', async () => {
    const api = apiContada();
    renderApp(ROTA, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'RDO — diário de obra' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Concretagem da laje do 2º pavimento.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo RDO' })).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('Cliente que tenta uma rota "de cliente" de RDO não vê nada nem chama a API', async () => {
    const api = apiContada();
    renderApp(`/cliente/obras/${OBRA_ID}/rdo`, 'Client');

    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('sem sessão a rota leva ao login e nenhuma chamada é feita', async () => {
    const api = apiContada();
    renderApp(ROTA);

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('a visão do Cliente não tem item nem rota de RDO', () => {
    const destinos = [CLIENT_NAV.hub.to, ...CLIENT_NAV.obra.map((i) => i.to), ...CLIENT_NAV.empresa.map((i) => i.to)];
    expect(destinos.some((to) => /rdo/i.test(to))).toBe(false);
    expect([CLIENT_NAV.hub.label, ...CLIENT_NAV.obra.map((i) => i.label)]).not.toContain('RDO');
    expect(CLIENT_NAV.obra).toHaveLength(8);
  });

  it('o item do admin fica entre "Gantt editável" e "Medições", sem restrição de papel e com o caminho da obra', () => {
    const rotulos = ADMIN_NAV.obra.map((i) => i.label);
    const i = rotulos.indexOf('RDO');
    expect(rotulos[i - 1]).toBe('Gantt editável');
    expect(rotulos[i + 1]).toBe('Medições');
    expect(ADMIN_NAV.obra[i]?.to).toBe('/admin/obras/:obraId/rdo');
    expect(ADMIN_NAV.obra[i]?.roles).toBeUndefined();
    expect(ADMIN_NAV.obra).toHaveLength(16);
  });
});
