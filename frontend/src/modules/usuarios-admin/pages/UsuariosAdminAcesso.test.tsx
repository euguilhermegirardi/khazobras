import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { etapasApi, LISTA as MEDICOES_LISTA, OBRA_ID, resumoApi } from '@/test/medicoesAdmin';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { listaApi, obrasApi, QUATRO, ROTA } from '@/test/usuariosAdmin';

const ITEM = 'Gestão de usuários';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });

describe('Gestão de usuários - acesso por perfil', () => {
  it('Master abre a tela e vê o item "Gestão de usuários" na sidebar, ativo', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');

    expect(await screen.findByRole('heading', { level: 1, name: ITEM })).toBeInTheDocument();
    const link = within(menu()).getByRole('link', { name: ITEM });
    expect(link).toHaveAttribute('href', '/admin/usuarios');
    expect(link).toHaveAttribute('aria-current', 'page');
  });

  it('Master vê o item também em outras telas do admin (hub)', async () => {
    server.use(obrasApi([]).handler);
    renderApp('/admin', 'Master');

    expect(
      await within(await screen.findByRole('navigation', { name: 'Navegação principal' })).findByRole('link', {
        name: ITEM,
      }),
    ).toHaveAttribute('href', '/admin/usuarios');
    expect(within(menu()).getByText('Khaz Engenharia')).toBeInTheDocument();
  });

  // Com a Administração (item 21, Admin e Master) o bloco da empresa passou a existir também para o Admin,
  // só que sem "Gestão de usuários" (decisão nova: a spec mudou).
  it('Admin não vê o item "Gestão de usuários"; o bloco da empresa traz "Fornecedores" e "Administração"', async () => {
    server.use(obrasApi([]).handler);
    renderApp('/admin', 'Admin');

    await screen.findByRole('heading', { level: 1 });
    expect(within(menu()).queryByRole('link', { name: ITEM })).not.toBeInTheDocument();
    expect(within(menu()).getByText('Khaz Engenharia')).toBeInTheDocument();
    expect(within(menu()).getByRole('link', { name: 'Administração' })).toBeInTheDocument();
    expect(within(menu()).getByRole('link', { name: 'Meus projetos' })).toBeInTheDocument();
  });

  it('Admin que digita a URL vai para "Sem permissão" e nenhum usuário é pedido', async () => {
    const lista = listaApi(QUATRO);
    server.use(lista.handler);
    renderApp(ROTA, 'Admin');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo usuário' })).not.toBeInTheDocument();
    expect(screen.queryByText('ana@example.com')).not.toBeInTheDocument();
    expect(lista.chamadas).toBe(0);
  });

  it('Cliente que digita a URL vai para "Sem permissão" e nenhum usuário é pedido', async () => {
    const lista = listaApi(QUATRO);
    server.use(lista.handler);
    renderApp(ROTA, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(lista.chamadas).toBe(0);
  });

  it('sem sessão a tela leva ao login e nenhum usuário é pedido', async () => {
    const lista = listaApi(QUATRO);
    server.use(lista.handler);
    renderApp(ROTA);

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(lista.chamadas).toBe(0);
  });

  it('o Cliente não vê o item nem o bloco da empresa, nem com uma obra aberta', async () => {
    server.use(
      http.get(`${API}/obras/${OBRA_ID}/medicoes`, () => HttpResponse.json([])),
      http.get(`${API}/obras/${OBRA_ID}/relatorios-mensais`, () => HttpResponse.json([])),
    );
    renderApp(`/cliente/obras/${OBRA_ID}/fechamento`, 'Client');

    await screen.findByRole('main');
    expect(within(menu()).getByRole('link', { name: 'Fechamento' })).toBeInTheDocument();
    expect(within(menu()).queryByRole('link', { name: ITEM })).not.toBeInTheDocument();
    expect(within(menu()).queryByText('Khaz Engenharia')).not.toBeInTheDocument();
  });

  it('com uma obra aberta, Admin segue com os itens da obra e sem o item de usuários; Master vê os dois blocos', async () => {
    server.use(resumoApi([]).handler, etapasApi([]));
    const { unmount } = renderApp(MEDICOES_LISTA, 'Admin');

    await screen.findByRole('heading', { level: 1, name: 'Medições' });
    for (const item of ADMIN_NAV.obra) {
      expect(within(menu()).getByRole('link', { name: item.label })).toBeInTheDocument();
    }
    expect(within(menu()).queryByRole('link', { name: ITEM })).not.toBeInTheDocument();
    unmount();

    server.use(resumoApi([]).handler, etapasApi([]));
    renderApp(MEDICOES_LISTA, 'Master');

    await screen.findByRole('heading', { level: 1, name: 'Medições' });
    for (const item of ADMIN_NAV.obra) {
      expect(within(menu()).getByRole('link', { name: item.label })).toBeInTheDocument();
    }
    expect(within(menu()).getByRole('link', { name: ITEM })).toBeInTheDocument();
  });
});

describe('Gestão de usuários - menus não mudaram para os outros blocos e perfis', () => {
  it('o bloco da obra do cliente continua com os 8 itens do SPEC §5, na ordem, sem item de empresa', () => {
    expect(CLIENT_NAV.obra.map((i) => i.label)).toEqual([
      'Dashboard',
      'Cronograma',
      'Fechamento',
      'Financeiro',
      'Contratos',
      'Relatório fotográfico',
      'Relatório mensal',
      'Projetos',
    ]);
    expect(CLIENT_NAV.empresa).toEqual([]);
    expect(CLIENT_NAV.obra.every((i) => i.roles === undefined)).toBe(true);
  });

  it('o bloco da obra do admin tem os 16 itens do SPEC §6 (Próximas ações após o Dashboard, depois Cronograma; RDO entre Gantt editável e Medições; Rentabilidade e KPIs entre Contratos e Relatório fotográfico; Estoque e Prestadores no fim), sem restrição de papel; só "Gestão de usuários" é de Master', () => {
    expect(ADMIN_NAV.obra.map((i) => i.label)).toEqual([
      'Dashboard',
      'Próximas ações',
      'Cronograma',
      'Gantt editável',
      'RDO',
      'Medições',
      'Financeiro',
      'Contratos',
      'Rentabilidade',
      'KPIs',
      'Relatório fotográfico',
      'Projetos',
      'Relatório ao cliente',
      'Notificar cliente',
      'Estoque',
      'Prestadores',
    ]);
    expect(ADMIN_NAV.obra.every((i) => i.roles === undefined)).toBe(true);
    expect(ADMIN_NAV.empresa.map((i) => [i.label, i.to, i.roles])).toEqual([
      ['Comparativo entre obras', '/admin/comparativo', undefined],
      ['Fornecedores', '/admin/fornecedores', undefined],
      ['Pipeline', '/admin/pipeline', undefined],
      [ITEM, '/admin/usuarios', ['Master']],
      ['Administração', '/admin/administracao', undefined],
      ['Histórico', '/admin/historico', ['Master']],
    ]);
  });
});

describe('Gestão de usuários - o handler padrão do servidor de testes não mascara nada', () => {
  it('o handler inicial só cobre o sino do cliente: nada de /users nem /obras', () => {
    const caminhos = server
      .listHandlers()
      .map((h) => ('info' in h ? String((h.info as { path?: unknown }).path) : 'websocket'));
    expect(caminhos).toEqual([`${API}/notificacoes/minhas`]);
  });
});
