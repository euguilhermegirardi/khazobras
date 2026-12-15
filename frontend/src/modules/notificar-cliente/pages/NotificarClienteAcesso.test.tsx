import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { renderApp } from '@/test/helpers';
import { destinatariosApi, ANA, OBRA_ID, ROTA } from '@/test/notificarCliente';
import { API, server } from '@/test/server';

const ITEM = 'Notificar cliente';

const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });

describe('Notificar cliente - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)(
    '%s abre a tela e vê o item ativo na sidebar, no fim do bloco da obra',
    async (role) => {
      server.use(destinatariosApi([ANA]).handler);
      renderApp(ROTA, role);

      expect(await screen.findByRole('heading', { level: 1, name: ITEM })).toBeInTheDocument();
      const link = within(menu()).getByRole('link', { name: ITEM });
      expect(link).toHaveAttribute('href', ROTA);
      expect(link).toHaveAttribute('aria-current', 'page');

      const linksDaObra = within(menu())
        .getAllByRole('link')
        .map((l) => l.textContent?.trim());
      const posicao = linksDaObra.indexOf(ITEM);
      expect(linksDaObra[posicao - 1]).toBe('Relatório ao cliente');
      expect(posicao).toBe(linksDaObra.indexOf('Relatório ao cliente') + 1);
    },
  );

  it('Cliente que digita a URL vai para "Sem permissão" e nenhum endpoint de notificação é chamado', async () => {
    const destinatarios = destinatariosApi([ANA]);
    let posts = 0;
    server.use(
      destinatarios.handler,
      http.post(`${API}/obras/${OBRA_ID}/notificacoes`, () => {
        posts += 1;
        return HttpResponse.json({ enviadas: 1 }, { status: 201 });
      }),
    );
    renderApp(ROTA, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: ITEM })).not.toBeInTheDocument();
    expect(screen.queryByText('Quem vai receber')).not.toBeInTheDocument();
    expect(screen.queryByText('Ana Souza')).not.toBeInTheDocument();
    expect(destinatarios.chamadas).toBe(0);
    expect(posts).toBe(0);
  });

  it('sem sessão a tela leva ao login e nenhum endpoint de notificação é chamado', async () => {
    const destinatarios = destinatariosApi([ANA]);
    server.use(destinatarios.handler);
    renderApp(ROTA);

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(destinatarios.chamadas).toBe(0);
  });

  it('o menu do Cliente não tem o item, nem com uma obra aberta', async () => {
    server.use(
      http.get(`${API}/obras/${OBRA_ID}/medicoes`, () => HttpResponse.json([])),
      http.get(`${API}/obras/${OBRA_ID}/relatorios-mensais`, () => HttpResponse.json([])),
    );
    renderApp(`/cliente/obras/${OBRA_ID}/fechamento`, 'Client');

    await screen.findByRole('main');
    expect(within(menu()).getByRole('link', { name: 'Fechamento' })).toBeInTheDocument();
    expect(within(menu()).queryByRole('link', { name: ITEM })).not.toBeInTheDocument();
  });
});

describe('Notificar cliente - menus', () => {
  it('o item é o 9º e último do bloco da obra do admin (SPEC §6 item 14), sem restrição de papel e com o caminho da obra', () => {
    const ultimo = ADMIN_NAV.obra[ADMIN_NAV.obra.length - 1];
    expect(ADMIN_NAV.obra).toHaveLength(9);
    expect(ultimo?.label).toBe(ITEM);
    expect(ultimo?.to).toBe('/admin/obras/:obraId/notificar-cliente');
    expect(ultimo?.roles).toBeUndefined();
  });

  it('o menu do cliente não mudou: 8 itens do SPEC §5, sem Notificar cliente', () => {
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
  });
});

describe('Notificar cliente - o handler padrão do servidor de testes não mascara nada', () => {
  it('o handler inicial só cobre o sino do cliente: nenhum handler de notificação por obra', () => {
    const caminhos = server
      .listHandlers()
      .map((h) => ('info' in h ? String((h.info as { path?: unknown }).path) : 'websocket'));
    expect(caminhos).toEqual([`${API}/notificacoes/minhas`]);
  });
});
