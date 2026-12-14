import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import type { Notificacao } from '@/interfaces/notificacao';
import { formatDateTime } from '@/utils/dates';

const OBRA_A = 'a1111111-1111-1111-1111-111111111111';
const OBRA_B = 'b2222222-2222-2222-2222-222222222222';
const USER = '11111111-1111-1111-1111-111111111111';

function notificacao(parcial: Partial<Notificacao> & { id: string }): Notificacao {
  return {
    obraId: OBRA_A,
    userId: USER,
    modulos: ['medicoes'],
    canal: 'email',
    enviadoAt: '2026-10-10T12:00:00Z',
    lidaAt: null,
    ...parcial,
  };
}

const obrasVazias = () =>
  http.get(`${API}/obras`, () => HttpResponse.json({ totalItems: 0, pageIndex: 0, pageSize: 50, items: [] }));
const lista = (itens: Notificacao[]) => http.get(`${API}/notificacoes/minhas`, () => HttpResponse.json(itens));
const dashboardIndisponivel = () =>
  http.get(`${API}/obras/:obraId/dashboard`, () => HttpResponse.json({ message: 'Indisponível' }, { status: 404 }));

async function abrirPainel() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /^Notificações/ }));
  return user;
}

describe('Sino de notificações: visibilidade por perfil', () => {
  it('aparece no topbar da visão cliente', async () => {
    server.use(obrasVazias(), lista([]));
    renderApp('/cliente', 'Client');
    expect(await screen.findByRole('button', { name: 'Notificações' })).toBeInTheDocument();
  });

  it.each(['Admin', 'Master'] as const)('não existe na visão %s e nem chama a API de notificações', async (role) => {
    let chamadas = 0;
    server.use(
      obrasVazias(),
      http.get(`${API}/notificacoes/minhas`, () => {
        chamadas += 1;
        return HttpResponse.json([]);
      }),
    );
    renderApp('/admin', role);
    expect(await screen.findByRole('button', { name: 'Sair' })).toBeInTheDocument();
    await screen.findByText(/Nenhum/i);
    expect(screen.queryByRole('button', { name: /Notificações/ })).not.toBeInTheDocument();
    expect(chamadas).toBe(0);
  });

  it('visão cliente continua sem botões de escrita além do sino (somente leitura)', async () => {
    server.use(obrasVazias(), lista([notificacao({ id: 'n1' })]));
    renderApp('/cliente', 'Client');
    expect(await screen.findByRole('button', { name: 'Notificações, 1 não lida' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /criar|editar|excluir/i })).not.toBeInTheDocument();
  });
});

describe('Sino de notificações: badge', () => {
  it('sem não lidas: sem badge e rótulo simples', async () => {
    server.use(obrasVazias(), lista([notificacao({ id: 'n1', lidaAt: '2026-10-11T10:00:00Z' })]));
    renderApp('/cliente', 'Client');
    expect(await screen.findByRole('button', { name: 'Notificações' })).toBeInTheDocument();
    expect(screen.queryByTestId('notificacoes-badge')).not.toBeInTheDocument();
  });

  it('1 não lida: badge "1" e rótulo no singular', async () => {
    server.use(obrasVazias(), lista([notificacao({ id: 'n1' })]));
    renderApp('/cliente', 'Client');
    expect(await screen.findByRole('button', { name: 'Notificações, 1 não lida' })).toBeInTheDocument();
    expect(screen.getByTestId('notificacoes-badge')).toHaveTextContent('1');
  });

  it('3 não lidas: rótulo no plural, lidas não contam', async () => {
    server.use(
      obrasVazias(),
      lista([
        notificacao({ id: 'n1' }),
        notificacao({ id: 'n2' }),
        notificacao({ id: 'n3' }),
        notificacao({ id: 'n4', lidaAt: '2026-10-11T10:00:00Z' }),
      ]),
    );
    renderApp('/cliente', 'Client');
    expect(await screen.findByRole('button', { name: 'Notificações, 3 não lidas' })).toBeInTheDocument();
    expect(screen.getByTestId('notificacoes-badge')).toHaveTextContent('3');
  });

  it('exatamente 9 não lidas mostra "9"; 10 mostra "9+"', async () => {
    const nove = Array.from({ length: 9 }, (_, i) => notificacao({ id: `n${i}` }));
    server.use(obrasVazias(), lista(nove));
    const primeiro = renderApp('/cliente', 'Client');
    expect(await screen.findByRole('button', { name: 'Notificações, 9 não lidas' })).toBeInTheDocument();
    expect(screen.getByTestId('notificacoes-badge')).toHaveTextContent(/^9$/);
    primeiro.unmount();

    server.use(lista([...nove, notificacao({ id: 'n9' })]));
    renderApp('/cliente', 'Client');
    expect(await screen.findByRole('button', { name: 'Notificações, 10 não lidas' })).toBeInTheDocument();
    expect(screen.getByTestId('notificacoes-badge')).toHaveTextContent('9+');
  });
});

describe('Sino de notificações: estados do painel', () => {
  it('carregando: mostra o esqueleto até a resposta chegar', async () => {
    let liberar: () => void = () => {};
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      obrasVazias(),
      http.get(`${API}/notificacoes/minhas`, async () => {
        await portao;
        return HttpResponse.json([]);
      }),
    );
    renderApp('/cliente', 'Client');
    await abrirPainel();
    expect(await screen.findByLabelText('Carregando notificações')).toBeInTheDocument();
    liberar();
    expect(await screen.findByText('Você não tem notificações.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Carregando notificações')).not.toBeInTheDocument();
  });

  it('vazio: mensagem amigável e título do painel', async () => {
    server.use(obrasVazias(), lista([]));
    renderApp('/cliente', 'Client');
    await abrirPainel();
    expect(await screen.findByText('Você não tem notificações.')).toBeInTheDocument();
    expect(screen.getByText('Notificações', { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Lista de notificações' })).not.toBeInTheDocument();
  });

  it('erro 500: mostra o código para o suporte e "Tentar novamente" recarrega', async () => {
    let chamadas = 0;
    server.use(
      obrasVazias(),
      http.get(`${API}/notificacoes/minhas`, () => {
        chamadas += 1;
        return chamadas === 1
          ? HttpResponse.json({ requestId: 'req-notif-500', message: 'Erro interno' }, { status: 500 })
          : HttpResponse.json([notificacao({ id: 'n1' })]);
      }),
    );
    renderApp('/cliente', 'Client');
    const user = await abrirPainel();
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Código para o suporte: req-notif-500');
    await user.click(within(alerta).getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('list', { name: 'Lista de notificações' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sucesso: lista com texto, data formatada e marcação lida/não lida', async () => {
    const enviadoAt = '2026-10-10T12:00:00Z';
    server.use(
      obrasVazias(),
      lista([
        notificacao({ id: 'n1', modulos: ['medicoes', 'financeiro'], enviadoAt }),
        notificacao({
          id: 'n2',
          modulos: ['cronograma'],
          enviadoAt: '2026-10-05T12:00:00Z',
          lidaAt: '2026-10-06T12:00:00Z',
        }),
      ]),
    );
    renderApp('/cliente', 'Client');
    await abrirPainel();
    const itens = within(await screen.findByRole('list', { name: 'Lista de notificações' })).getAllByRole('listitem');
    expect(itens).toHaveLength(2);
    expect(itens[0]).toHaveTextContent('Atualizamos: Fechamento e Financeiro');
    expect(itens[0]).toHaveTextContent(formatDateTime(enviadoAt));
    expect(itens[0]).toHaveTextContent('(não lida)');
    expect(itens[1]).toHaveTextContent('Atualizamos: Cronograma');
    expect(itens[1]).toHaveTextContent('(lida)');
    expect(itens[1]).not.toHaveTextContent('(não lida)');
  });

  it('ordena do mais recente para o mais antigo, independente da ordem do servidor', async () => {
    server.use(
      obrasVazias(),
      lista([
        notificacao({ id: 'velha', modulos: ['contratos'], enviadoAt: '2026-01-01T10:00:00Z' }),
        notificacao({ id: 'nova', modulos: ['projetos'], enviadoAt: '2026-12-01T10:00:00Z' }),
        notificacao({ id: 'meio', modulos: ['cronograma'], enviadoAt: '2026-06-01T10:00:00Z' }),
      ]),
    );
    renderApp('/cliente', 'Client');
    await abrirPainel();
    const itens = within(await screen.findByRole('list', { name: 'Lista de notificações' })).getAllByRole('listitem');
    expect(itens.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Projetos'),
      expect.stringContaining('Cronograma'),
      expect.stringContaining('Contratos'),
    ]);
  });
});

describe('Sino de notificações: texto dos módulos', () => {
  async function textoDoPrimeiroItem(modulos: string[]) {
    server.use(obrasVazias(), lista([notificacao({ id: 'n1', modulos })]));
    renderApp('/cliente', 'Client');
    await abrirPainel();
    const itens = within(await screen.findByRole('list', { name: 'Lista de notificações' })).getAllByRole('listitem');
    return itens[0] as HTMLElement;
  }

  it('une rótulos repetidos (medicoes + fechamento = um só)', async () => {
    const item = await textoDoPrimeiroItem(['medicoes', 'fechamento']);
    expect(item).toHaveTextContent('Atualizamos: Fechamento');
    expect(item).not.toHaveTextContent('Fechamento e Fechamento');
  });

  it('três módulos: "A, B e C"', async () => {
    const item = await textoDoPrimeiroItem(['cronograma', 'financeiro', 'contratos']);
    expect(item).toHaveTextContent('Atualizamos: Cronograma, Financeiro e Contratos');
  });

  it('módulo desconhecido vira texto legível', async () => {
    const item = await textoDoPrimeiroItem(['relatorio_extra']);
    expect(item).toHaveTextContent('Atualizamos: Relatorio extra');
  });

  it('lista de módulos vazia: "Atualizamos a sua obra"', async () => {
    const item = await textoDoPrimeiroItem([]);
    expect(item).toHaveTextContent('Atualizamos a sua obra');
  });

  it('conteúdo com HTML/script é renderizado como texto, nunca interpretado', async () => {
    const malicioso = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
    const item = await textoDoPrimeiroItem([malicioso]);
    expect(item.textContent).toContain('<img src=x onerror=');
    expect(item.textContent).toContain('<script>');
    expect(item.querySelector('img')).toBeNull();
    expect(item.querySelector('script')).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });
});

describe('Sino de notificações: abrir e marcar como lida', () => {
  it('cada item é link para o dashboard da obra', async () => {
    server.use(
      obrasVazias(),
      lista([
        notificacao({ id: 'n1', obraId: OBRA_A, enviadoAt: '2026-10-10T12:00:00Z' }),
        notificacao({ id: 'n2', obraId: OBRA_B, enviadoAt: '2026-10-09T12:00:00Z' }),
      ]),
    );
    renderApp('/cliente', 'Client');
    await abrirPainel();
    const links = within(await screen.findByRole('list', { name: 'Lista de notificações' })).getAllByRole('link');
    expect(links[0]).toHaveAttribute('href', `/cliente/obras/${OBRA_A}`);
    expect(links[1]).toHaveAttribute('href', `/cliente/obras/${OBRA_B}`);
  });

  it('clicar em item não lido: POST marcar-lida, relê a lista, badge diminui, painel fecha e abre a obra', async () => {
    let itens = [
      notificacao({ id: 'n1', obraId: OBRA_B }),
      notificacao({ id: 'n2', enviadoAt: '2026-10-09T12:00:00Z' }),
    ];
    const posts: string[] = [];
    let leituras = 0;
    server.use(
      obrasVazias(),
      dashboardIndisponivel(),
      http.get(`${API}/notificacoes/minhas`, () => {
        leituras += 1;
        return HttpResponse.json(itens);
      }),
      http.post(`${API}/notificacoes/:id/marcar-lida`, ({ params }) => {
        posts.push(String(params.id));
        itens = itens.map((n) => (n.id === params.id ? { ...n, lidaAt: '2026-10-12T09:00:00Z' } : n));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderApp('/cliente', 'Client');
    const user = await abrirPainel();
    await screen.findByRole('button', { name: 'Notificações, 2 não lidas' });
    await user.click(
      within(await screen.findByRole('list', { name: 'Lista de notificações' })).getAllByRole('link')[0] as HTMLElement,
    );

    await waitFor(() => expect(posts).toEqual(['n1']));
    expect(await screen.findByRole('button', { name: 'Notificações, 1 não lida' })).toBeInTheDocument();
    expect(screen.getByTestId('notificacoes-badge')).toHaveTextContent('1');
    expect(leituras).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole('list', { name: 'Lista de notificações' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Notificações, 1 não lida' })).toBeInTheDocument();
  });

  it('clicar em item já lido não faz POST', async () => {
    const posts: string[] = [];
    server.use(
      obrasVazias(),
      dashboardIndisponivel(),
      lista([notificacao({ id: 'lida', lidaAt: '2026-10-11T10:00:00Z' })]),
      http.post(`${API}/notificacoes/:id/marcar-lida`, ({ params }) => {
        posts.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderApp('/cliente', 'Client');
    const user = await abrirPainel();
    await user.click(await screen.findByRole('link', { name: /Atualizamos/ }));
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Lista de notificações' })).not.toBeInTheDocument());
    expect(posts).toEqual([]);
  });

  it.each([403, 404])('POST com %i mostra aviso de erro sem derrubar o sino', async (status) => {
    server.use(
      obrasVazias(),
      dashboardIndisponivel(),
      lista([notificacao({ id: 'n1' })]),
      http.post(`${API}/notificacoes/:id/marcar-lida`, () => HttpResponse.json({ message: 'Negado' }, { status })),
    );
    renderApp('/cliente', 'Client');
    const user = await abrirPainel();
    await user.click(await screen.findByRole('link', { name: /Atualizamos/ }));
    // O painel fecha ao clicar; reabre para ver o aviso.
    await user.click(await screen.findByRole('button', { name: /^Notificações/ }));
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('alert')
          .some((a) => a.textContent === 'Não foi possível marcar como lida. Tente novamente.'),
      ).toBe(true),
    );
  });

  it('sem polling: a lista é buscada uma única vez enquanto nada acontece', async () => {
    let leituras = 0;
    server.use(
      obrasVazias(),
      http.get(`${API}/notificacoes/minhas`, () => {
        leituras += 1;
        return HttpResponse.json([notificacao({ id: 'n1' })]);
      }),
    );
    renderApp('/cliente', 'Client');
    await screen.findByRole('button', { name: 'Notificações, 1 não lida' });
    await abrirPainel();
    await screen.findByRole('list', { name: 'Lista de notificações' });
    expect(leituras).toBe(1);
  });
});

describe('Sino de notificações: teclado', () => {
  it('Enter e Espaço abrem; Esc fecha e devolve o foco ao sino', async () => {
    server.use(obrasVazias(), lista([notificacao({ id: 'n1' })]));
    renderApp('/cliente', 'Client');
    const user = userEvent.setup();
    const sino = await screen.findByRole('button', { name: 'Notificações, 1 não lida' });

    sino.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('list', { name: 'Lista de notificações' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Lista de notificações' })).not.toBeInTheDocument());
    await waitFor(() => expect(sino).toHaveFocus());

    await user.keyboard(' ');
    expect(await screen.findByRole('list', { name: 'Lista de notificações' })).toBeInTheDocument();
  });

  it('lista longa (30, todas não lidas): Tab chega ao primeiro e ao último item, Shift+Tab volta, e o último é acionável por Enter', async () => {
    const TOTAL = 30;
    const itens = Array.from({ length: TOTAL }, (_, i) =>
      notificacao({ id: `n${i}`, enviadoAt: new Date(Date.UTC(2026, 9, 1) + i * 3600e3).toISOString() }),
    );
    const posts: string[] = [];
    server.use(
      obrasVazias(),
      dashboardIndisponivel(),
      lista(itens),
      http.post(`${API}/notificacoes/:id/marcar-lida`, ({ params }) => {
        posts.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderApp('/cliente', 'Client');
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const sino = await screen.findByRole('button', { name: `Notificações, ${TOTAL} não lidas` });
    sino.focus();
    await user.keyboard('{Enter}');
    const painel = await screen.findByRole('list', { name: 'Lista de notificações' });
    const links = within(painel).getAllByRole('link');
    expect(links).toHaveLength(TOTAL);
    const primeiro = links[0] as HTMLElement;
    const ultimo = links[TOTAL - 1] as HTMLElement;

    // Tab a partir do sino chega ao primeiro item (com margem para controles do painel antes da lista)
    for (let i = 0; i < 5 && document.activeElement !== primeiro; i += 1) await user.tab();
    expect(primeiro).toHaveFocus();

    // percorre todos os itens e chega ao último
    for (let i = 1; i < TOTAL; i += 1) {
      await user.tab();
      expect(links[i]).toHaveFocus();
    }
    expect(ultimo).toHaveFocus();

    // Shift+Tab volta ao penúltimo
    await user.tab({ shift: true });
    expect(links[TOTAL - 2]).toHaveFocus();

    // o último item (mais antigo, fim da rolagem) continua acionável pelo teclado
    await user.tab();
    expect(ultimo).toHaveFocus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(posts).toEqual(['n0']));
  }, 20000);
});
