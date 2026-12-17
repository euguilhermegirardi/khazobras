import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { auditoriaApi, gerar, ROTA } from '@/test/auditoria';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });
const hrefsDaEmpresa = () =>
  within(menu())
    .getAllByRole('link')
    .map((a) => a.getAttribute('href'))
    .filter((h) =>
      [
        '/admin/fornecedores',
        '/admin/pipeline',
        '/admin/usuarios',
        '/admin/administracao',
        '/admin/historico',
      ].includes(h ?? ''),
    );

function apiContada() {
  const api = auditoriaApi(gerar(3));
  server.use(...api.handlers);
  return api;
}

describe('Histórico - acesso por perfil', () => {
  it('Master entra, vê o título, a tabela e envia o Bearer nas duas chamadas', async () => {
    const api = apiContada();
    renderApp(ROTA, 'Master');

    expect(await screen.findByRole('heading', { level: 1, name: 'Histórico' })).toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(api.autorizacoes.length).toBeGreaterThanOrEqual(2);
    expect(api.autorizacoes.every((a) => a.startsWith('Bearer '))).toBe(true);
    expect(api.caminhos.some((c) => c.startsWith('/auditoria/opcoes'))).toBe(true);
  });

  it('o item "Histórico" fica ativo e vem depois de Administração (Master)', async () => {
    apiContada();
    renderApp(ROTA, 'Master');
    await screen.findByRole('table');

    const link = within(menu()).getByRole('link', { name: 'Histórico' });
    expect(link).toHaveAttribute('href', '/admin/historico');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(hrefsDaEmpresa()).toEqual([
      '/admin/fornecedores',
      '/admin/pipeline',
      '/admin/usuarios',
      '/admin/administracao',
      '/admin/historico',
    ]);
  });

  it('Admin digita a URL: vai para "Sem permissão", sem dados, sem item de menu e SEM nenhuma chamada à API', async () => {
    const api = apiContada();
    renderApp(ROTA, 'Admin');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Histórico' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Registros de auditoria')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Histórico' })).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('o menu do Admin não tem "Histórico" nem "Gestão de usuários"', async () => {
    const api = apiContada();
    renderApp('/admin/administracao', 'Admin');
    await screen.findByRole('navigation', { name: 'Navegação principal' });

    expect(within(menu()).queryByRole('link', { name: 'Histórico' })).not.toBeInTheDocument();
    expect(hrefsDaEmpresa()).not.toContain('/admin/historico');
    expect(api.chamadas).toBe(0);
  });

  it('Cliente digita a URL: "Sem permissão", nenhum dado e nenhuma chamada à API', async () => {
    const api = apiContada();
    renderApp(ROTA, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Histórico' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Histórico' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ver detalhes/ })).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('Cliente numa rota "de cliente" de histórico não vê nada nem chama a API', async () => {
    const api = apiContada();
    renderApp('/cliente/historico', 'Client');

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

  it('nenhuma rota nem item da visão do Cliente toca auditoria ou histórico', () => {
    const itens = [CLIENT_NAV.hub, ...CLIENT_NAV.obra, ...CLIENT_NAV.empresa];
    expect(
      itens.some((i) => /auditoria|hist[óo]rico|\/log/i.test(i.to) || /hist[óo]rico|auditoria|log/i.test(i.label)),
    ).toBe(false);
  });

  it('na navegação do admin o item é o último e só do Master', () => {
    const indice = ADMIN_NAV.empresa.findIndex((i) => i.label === 'Histórico');
    expect(indice).toBe(ADMIN_NAV.empresa.length - 1);
    const item = ADMIN_NAV.empresa[indice];
    expect(item?.to).toBe('/admin/historico');
    expect(item?.roles).toEqual(['Master']);
    expect(ADMIN_NAV.empresa[indice - 1]?.label).toBe('Administração');
  });

  it('a tela é somente leitura: Master não tem botão de criar, editar nem excluir e nada é escrito', async () => {
    const api = apiContada();
    renderApp(ROTA, 'Master');
    await screen.findByRole('table');

    expect(
      screen.queryByRole('button', { name: /adicionar|novo|criar|editar|excluir|remover|salvar/i }),
    ).not.toBeInTheDocument();
    expect(api.escritas).toEqual([]);
  });
});
