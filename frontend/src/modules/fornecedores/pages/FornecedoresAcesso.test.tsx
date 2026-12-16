import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CLIENT_NAV } from '@/layouts/navigation';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';
import { FORNECEDORES_TRES, fornecedoresApi, ROTA } from '@/test/fornecedores';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });
const nomesDoMenu = () =>
  within(menu())
    .getAllByRole('link')
    .map((a) => a.textContent?.trim());

/** Registra todas as chamadas do módulo e conta cada uma: Cliente e quem não tem sessão não podem fazer nenhuma. */
function apiContada() {
  const api = fornecedoresApi(FORNECEDORES_TRES);
  server.use(...api.handlers);
  return { chamadas: () => api.gets + api.posts.length + api.puts.length + api.deletes.length };
}

describe('Fornecedores - acesso por perfil', () => {
  it('Admin entra, vê o título e o item "Fornecedores" ativo; sem "Gestão de usuários"', async () => {
    apiContada();
    renderApp(ROTA, 'Admin');

    expect(await screen.findByRole('heading', { level: 1, name: 'Fornecedores' })).toBeInTheDocument();
    const link = within(menu()).getByRole('link', { name: 'Fornecedores' });
    expect(link).toHaveAttribute('href', '/admin/fornecedores');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(within(menu()).queryByRole('link', { name: 'Gestão de usuários' })).not.toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('Admin: "Fornecedores" é o primeiro item do bloco da empresa, antes de "Administração"', async () => {
    apiContada();
    renderApp(ROTA, 'Admin');
    await screen.findByRole('heading', { level: 1, name: 'Fornecedores' });

    const nomes = nomesDoMenu();
    expect(nomes.indexOf('Fornecedores')).toBeGreaterThanOrEqual(0);
    expect(nomes.indexOf('Fornecedores')).toBeLessThan(nomes.indexOf('Administração'));
  });

  it('Master entra e a ordem do menu é Fornecedores, Pipeline, Gestão de usuários, Administração (SPEC §6)', async () => {
    apiContada();
    renderApp(ROTA, 'Master');
    expect(await screen.findByRole('heading', { level: 1, name: 'Fornecedores' })).toBeInTheDocument();

    const nomes = nomesDoMenu();
    const i = nomes.indexOf('Fornecedores');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(nomes.slice(i, i + 4)).toEqual(['Fornecedores', 'Pipeline', 'Gestão de usuários', 'Administração']);
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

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
    expect(screen.queryByRole('heading', { name: 'Fornecedores' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Cimento Forte Ltda')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Editar|Remover) / })).not.toBeInTheDocument();
    expect(api.chamadas()).toBe(0);
  });

  it('sem sessão a rota leva ao login e nenhuma chamada é feita', async () => {
    const api = apiContada();
    renderApp(ROTA);

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(api.chamadas()).toBe(0);
  });

  it('a visão do Cliente não tem item nem rota de Fornecedores', () => {
    const destinos = [CLIENT_NAV.hub.to, ...CLIENT_NAV.obra.map((i) => i.to), ...CLIENT_NAV.empresa.map((i) => i.to)];
    expect(destinos.some((to) => /fornecedor/i.test(to))).toBe(false);
    expect([CLIENT_NAV.hub.label, ...CLIENT_NAV.obra.map((i) => i.label)]).not.toContain('Fornecedores');
    expect(CLIENT_NAV.empresa).toEqual([]);
  });
});
