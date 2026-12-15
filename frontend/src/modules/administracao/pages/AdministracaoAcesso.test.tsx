import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CLIENT_NAV } from '@/layouts/navigation';
import { empresaApi, EMPRESA_PREENCHIDA, equipeListaApi, ROTA, senhaApi } from '@/test/administracao';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });

/** Registra as quatro chamadas da tela e conta cada uma: o Cliente e quem não tem sessão não pode fazer nenhuma. */
function apiContada() {
  const empresa = empresaApi(EMPRESA_PREENCHIDA);
  const equipe = equipeListaApi([]);
  const senha = senhaApi();
  server.use(...empresa.handlers, equipe.handler, senha.handler);
  return {
    chamadas: () => empresa.gets + empresa.puts.length + equipe.gets + senha.corpos.length,
  };
}

describe('Administração - acesso por perfil', () => {
  it('Admin entra, vê o título e o item "Administração" ativo, sem "Gestão de usuários"', async () => {
    apiContada();
    renderApp(ROTA, 'Admin');

    expect(await screen.findByRole('heading', { level: 1, name: 'Administração' })).toBeInTheDocument();
    const link = within(menu()).getByRole('link', { name: 'Administração' });
    expect(link).toHaveAttribute('href', '/admin/administracao');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(within(menu()).queryByRole('link', { name: 'Gestão de usuários' })).not.toBeInTheDocument();
  });

  it('Master entra e o item "Administração" vem logo depois de "Gestão de usuários" (ordem do SPEC §6)', async () => {
    apiContada();
    renderApp(ROTA, 'Master');

    expect(await screen.findByRole('heading', { level: 1, name: 'Administração' })).toBeInTheDocument();
    const nomes = within(menu())
      .getAllByRole('link')
      .map((a) => a.textContent?.trim());
    const posicaoUsuarios = nomes.indexOf('Gestão de usuários');
    expect(posicaoUsuarios).toBeGreaterThanOrEqual(0);
    expect(nomes[posicaoUsuarios + 1]).toBe('Administração');
  });

  it('as duas abas (Empresa e Segurança) existem e a de Empresa abre primeiro, com a equipe logo abaixo', async () => {
    apiContada();
    renderApp(ROTA, 'Admin');

    const abas = await screen.findByRole('tablist', { name: 'Seções da administração' });
    expect(within(abas).getByRole('tab', { name: 'Empresa' })).toHaveAttribute('aria-selected', 'true');
    expect(within(abas).getByRole('tab', { name: 'Segurança' })).toHaveAttribute('aria-selected', 'false');
    expect(await screen.findByText('Equipe / colaboradores fixos')).toBeInTheDocument();
  });

  it('Cliente que digita a URL vai para "Sem permissão" e nenhuma chamada é feita', async () => {
    const api = apiContada();
    renderApp(ROTA, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Administração' })).not.toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Dados da empresa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar colaborador' })).not.toBeInTheDocument();
    expect(api.chamadas()).toBe(0);
  });

  it('sem sessão a tela leva ao login e nenhuma chamada é feita', async () => {
    const api = apiContada();
    renderApp(ROTA);

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(api.chamadas()).toBe(0);
  });

  it('a visão do Cliente não tem item nem rota de Administração/equipe (valorDiaria é custo interno)', () => {
    const destinos = CLIENT_NAV.obra.map((i) => i.to).concat(CLIENT_NAV.hub.to);
    expect(destinos.some((to) => /administra|equipe|empresa/i.test(to))).toBe(false);
    expect(CLIENT_NAV.empresa).toEqual([]);
  });
});
