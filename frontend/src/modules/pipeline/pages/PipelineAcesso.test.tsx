import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { renderApp } from '@/test/helpers';
import { OPORTUNIDADES, pipelineApi, ROTA } from '@/test/pipeline';
import { server } from '@/test/server';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });
const hrefsDaEmpresa = () =>
  within(menu())
    .getAllByRole('link')
    .map((a) => a.getAttribute('href'))
    .filter((h) =>
      ['/admin/fornecedores', '/admin/pipeline', '/admin/usuarios', '/admin/administracao'].includes(h ?? ''),
    );

/** Registra o módulo e conta cada chamada: Cliente e quem não tem sessão não podem fazer nenhuma. */
function apiContada() {
  const api = pipelineApi(OPORTUNIDADES);
  server.use(...api.handlers);
  return api;
}

describe('Pipeline - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)('%s entra, vê o título e a tabela, e envia o Bearer', async (role) => {
    const api = apiContada();
    renderApp(ROTA, role);

    expect(await screen.findByRole('heading', { level: 1, name: 'Pipeline' })).toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(api.autorizacoes.length).toBeGreaterThan(0);
    expect(api.autorizacoes.every((a) => a.startsWith('Bearer '))).toBe(true);
  });

  it('o item "Pipeline" fica ativo na rota e entre Fornecedores e Gestão de usuários (Master)', async () => {
    apiContada();
    renderApp(ROTA, 'Master');
    await screen.findByRole('table');

    const link = within(menu()).getByRole('link', { name: 'Pipeline' });
    expect(link).toHaveAttribute('href', '/admin/pipeline');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(hrefsDaEmpresa()).toEqual([
      '/admin/fornecedores',
      '/admin/pipeline',
      '/admin/usuarios',
      '/admin/administracao',
    ]);
  });

  it('para o Admin o item existe e "Gestão de usuários" não (continua entre Fornecedores e Administração)', async () => {
    apiContada();
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');

    expect(within(menu()).getByRole('link', { name: 'Pipeline' })).toBeInTheDocument();
    expect(within(menu()).queryByRole('link', { name: 'Gestão de usuários' })).not.toBeInTheDocument();
    expect(hrefsDaEmpresa()).toEqual(['/admin/fornecedores', '/admin/pipeline', '/admin/administracao']);
  });

  it('Admin e Master veem os botões de escrita (adicionar, editar, remover) e o seletor de etapa', async () => {
    for (const role of ['Admin', 'Master'] as const) {
      apiContada();
      const { unmount } = renderApp(ROTA, role);
      await screen.findByRole('table');
      expect(screen.getByRole('button', { name: 'Adicionar oportunidade' })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Editar / }).length).toBeGreaterThan(0);
      expect(screen.getAllByRole('button', { name: /^Remover / }).length).toBeGreaterThan(0);
      expect(screen.getAllByLabelText(/^Etapa de /).length).toBeGreaterThan(0);
      unmount();
      server.resetHandlers();
    }
  });

  it('Cliente que digita a URL vai para "Sem permissão", sem dados nem ações e nenhuma chamada à API', async () => {
    const api = apiContada();
    renderApp(ROTA, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pipeline' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Reforma Silva')).not.toBeInTheDocument();
    expect(screen.queryByText('Oportunidades em aberto')).not.toBeInTheDocument();
    expect(screen.queryByText('Valor em aberto')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pipeline' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adicionar oportunidade|^Editar |^Remover / })).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('Cliente que tenta uma rota "de cliente" de pipeline não vê nada nem chama a API', async () => {
    const api = apiContada();
    renderApp('/cliente/pipeline', 'Client');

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

  it('a visão do Cliente não tem item nem rota de Pipeline (SPEC §5; valor e probabilidade são internos)', () => {
    const itens = [CLIENT_NAV.hub, ...CLIENT_NAV.obra, ...CLIENT_NAV.empresa];
    expect(itens.some((i) => /pipeline/i.test(i.to) || /pipeline/i.test(i.label))).toBe(false);
  });

  it('na navegação do admin o item vem logo depois de Fornecedores, sem restrição de papel', () => {
    const indice = ADMIN_NAV.empresa.findIndex((i) => i.label === 'Pipeline');
    expect(indice).toBe(1);
    expect(ADMIN_NAV.empresa[indice]?.to).toBe('/admin/pipeline');
    expect(ADMIN_NAV.empresa[indice]?.roles).toBeUndefined();
    expect(ADMIN_NAV.empresa[indice - 1]?.label).toBe('Fornecedores');
    expect(ADMIN_NAV.empresa[indice + 1]?.label).toBe('Gestão de usuários');
  });
});
