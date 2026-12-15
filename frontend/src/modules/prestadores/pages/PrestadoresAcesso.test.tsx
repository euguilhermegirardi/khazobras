import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { renderApp } from '@/test/helpers';
import { OBRA_ID, PRESTADORES_TRES, prestadoresApi, ROTA } from '@/test/prestadores';
import { server } from '@/test/server';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });
const linksDaObra = () =>
  within(menu())
    .getAllByRole('link')
    .filter((a) => a.getAttribute('href')?.startsWith(`/admin/obras/${OBRA_ID}`))
    .map((a) => a.textContent?.trim());

/** Registra o módulo e conta cada chamada: Cliente e quem não tem sessão não podem fazer nenhuma. */
function apiContada() {
  const api = prestadoresApi(PRESTADORES_TRES);
  server.use(...api.handlers);
  return api;
}

describe('Prestadores - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)(
    '%s entra, vê o título e o item "Prestadores" ativo, como último do bloco da obra (10 itens)',
    async (role) => {
      apiContada();
      renderApp(ROTA, role);

      expect(await screen.findByRole('heading', { level: 1, name: 'Prestadores' })).toBeInTheDocument();
      const link = within(menu()).getByRole('link', { name: 'Prestadores' });
      expect(link).toHaveAttribute('href', ROTA);
      expect(link).toHaveAttribute('aria-current', 'page');

      const nomes = linksDaObra();
      expect(nomes).toHaveLength(10);
      expect(nomes[nomes.length - 1]).toBe('Prestadores');
      expect(nomes[nomes.length - 2]).toBe('Notificar cliente');
      expect(await screen.findByRole('table')).toBeInTheDocument();
    },
  );

  it('Admin e Master veem os botões de escrita (adicionar, editar, remover)', async () => {
    for (const role of ['Admin', 'Master'] as const) {
      apiContada();
      const { unmount } = renderApp(ROTA, role);
      await screen.findByRole('table');
      expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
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
    expect(screen.queryByRole('heading', { name: 'Prestadores' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Carlos Pedreiro')).not.toBeInTheDocument();
    expect(screen.queryByText('Total contratado')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Editar|Remover) / })).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('Cliente que tenta uma rota "de cliente" de prestadores não vê nada nem chama a API', async () => {
    const api = apiContada();
    renderApp(`/cliente/obras/${OBRA_ID}/prestadores`, 'Client');

    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Total contratado')).not.toBeInTheDocument();
    expect(screen.queryByText('Carlos Pedreiro')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('sem sessão a rota leva ao login e nenhuma chamada é feita', async () => {
    const api = apiContada();
    renderApp(ROTA);

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('a visão do Cliente não tem item nem rota de Prestadores (regra 7: valor de contrato é interno)', () => {
    const destinos = [CLIENT_NAV.hub.to, ...CLIENT_NAV.obra.map((i) => i.to), ...CLIENT_NAV.empresa.map((i) => i.to)];
    expect(destinos.some((to) => /prestador/i.test(to))).toBe(false);
    expect([CLIENT_NAV.hub.label, ...CLIENT_NAV.obra.map((i) => i.label)]).not.toContain('Prestadores');
    expect(CLIENT_NAV.obra).toHaveLength(8);
  });

  it('o item é o 10º do bloco da obra do admin, sem restrição de papel e com o caminho da obra', () => {
    const item = ADMIN_NAV.obra[9];
    expect(ADMIN_NAV.obra).toHaveLength(10);
    expect(item?.label).toBe('Prestadores');
    expect(item?.to).toBe('/admin/obras/:obraId/prestadores');
    expect(item?.roles).toBeUndefined();
  });
});
