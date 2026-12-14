import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Usuario, UsuarioObra } from '@/interfaces/usuario';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import {
  CLIENTE,
  detalhe,
  ID_ADMIN,
  ID_CLIENTE,
  ID_INATIVO,
  ID_MASTER,
  listaApi,
  OBRA_A,
  OBRA_B,
  OBRA_C,
  OBRA_VINCULADA_A,
  obra,
  obraDoUsuario,
  obrasApi,
  OBRAS_TRES,
  QUATRO,
  ROTA,
} from '@/test/usuariosAdmin';

const user = () => userEvent.setup();

const CONFLITO =
  'Não foi possível desativar este usuário. Você não pode desativar a si mesmo e precisa haver ao menos um Master ativo.';

/** API em memória do PATCH /users/{id}/ativo: reflete a mudança na lista. */
function ativoApi(lista: Usuario[], resposta?: () => Response | Promise<Response>) {
  const estado = { lista, patches: [] as { id: string; body: unknown }[] };
  const api = listaApi(lista);
  const patch = http.patch(`${API}/users/:id/ativo`, async ({ params, request }) => {
    const body = (await request.json()) as { isActive: boolean };
    estado.patches.push({ id: String(params.id), body });
    if (resposta) return resposta();
    estado.lista = estado.lista.map((u) => (u.id === params.id ? { ...u, isActive: body.isActive } : u));
    api.definir(estado.lista);
    return new HttpResponse(null, { status: 204 });
  });
  return { ...api, estado, handlers: [api.handler, patch] };
}

describe('Gestão de usuários - desativar e reativar', () => {
  it('desativar: pede confirmação com o aviso, envia {isActive:false} e a lista passa a mostrar Inativo', async () => {
    const api = ativoApi(QUATRO);
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Alice Admin' }));

    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    expect(dialog).toHaveTextContent('Alice Admin não conseguirá mais entrar no sistema.');
    expect(dialog).toHaveTextContent('Sessões já abertas podem continuar ativas até expirarem.');
    expect(api.estado.patches).toHaveLength(0);

    await u.click(within(dialog).getByRole('button', { name: 'Desativar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.estado.patches).toEqual([{ id: ID_ADMIN, body: { isActive: false } }]);
    expect(await screen.findByText('Usuário desativado.')).toBeInTheDocument();
    const linha = (await screen.findByRole('button', { name: 'Reativar Alice Admin' })).closest('tr') as HTMLElement;
    expect(linha).toHaveTextContent('Inativo');
  });

  it('reativar: confirmação sem o aviso de sessão, envia {isActive:true} e a linha volta a Ativo', async () => {
    const api = ativoApi(QUATRO);
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Reativar Ivo Inativo' }));

    const dialog = await screen.findByRole('dialog', { name: 'Reativar usuário' });
    expect(dialog).toHaveTextContent('Ivo Inativo poderá entrar no sistema novamente.');
    expect(dialog).not.toHaveTextContent('Sessões já abertas');
    await u.click(within(dialog).getByRole('button', { name: 'Reativar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.estado.patches).toEqual([{ id: ID_INATIVO, body: { isActive: true } }]);
    expect(await screen.findByText('Usuário reativado.')).toBeInTheDocument();
    const linha = (await screen.findByRole('button', { name: 'Desativar Ivo Inativo' })).closest('tr') as HTMLElement;
    expect(within(linha).getByText('Ativo')).toBeInTheDocument();
    expect(within(linha).queryByText('Inativo')).not.toBeInTheDocument();
  });

  it('cancelar a confirmação não envia nada e a lista fica igual', async () => {
    const api = ativoApi(QUATRO);
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.estado.patches).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Desativar Ana Cliente' })).toBeInTheDocument();
    expect(screen.queryByText('Usuário desativado.')).not.toBeInTheDocument();
  });

  it('409 (a si mesmo / último Master): mostra o texto fixo em português, sem o texto do servidor, e o diálogo fica', async () => {
    const api = ativoApi(QUATRO, () =>
      HttpResponse.json({ message: 'Voce nao pode desativar a si mesmo.' }, { status: 409 }),
    );
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Marcos Master' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Desativar' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(CONFLITO);
    expect(dialog).not.toHaveTextContent('Voce nao pode');
    expect(screen.getByRole('dialog', { name: 'Desativar usuário' })).toBeInTheDocument();
    expect(api.estado.patches).toEqual([{ id: ID_MASTER, body: { isActive: false } }]);
    // A lista segue refletindo o servidor: o Master continua Ativo.
    const linha = screen
      .getByRole('button', { name: 'Desativar Marcos Master', hidden: true })
      .closest('tr') as HTMLElement;
    expect(within(linha).getByText('Ativo')).toBeInTheDocument();
    expect(screen.queryByText('Usuário desativado.')).not.toBeInTheDocument();
  });

  it('404: usuário que já não existe mostra a mensagem de não encontrado', async () => {
    const api = ativoApi(QUATRO, () => new HttpResponse(null, { status: 404 }));
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Desativar' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Usuário não encontrado. Feche e atualize a página.',
    );
  });

  it('500: mostra a mensagem com o código de suporte e mantém o diálogo para tentar de novo', async () => {
    const api = ativoApi(QUATRO, () =>
      HttpResponse.json({ requestId: 'req-ativo-500', message: 'Erro interno.' }, { status: 500 }),
    );
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Desativar' }));

    const alerta = await within(dialog).findByRole('alert');
    expect(alerta).toHaveTextContent('Erro interno.');
    expect(alerta).toHaveTextContent('Código para o suporte: req-ativo-500');
    expect(within(dialog).getByRole('button', { name: 'Desativar' })).toBeEnabled();
  });

  it('falha de rede: mensagem padrão da ação', async () => {
    server.use(
      listaApi(QUATRO).handler,
      http.patch(`${API}/users/:id/ativo`, () => HttpResponse.error()),
    );
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Desativar' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Não foi possível conectar ao servidor.');
  });

  it('durante o envio os botões ficam desabilitados e o clique duplo manda uma única requisição', async () => {
    let liberar!: () => void;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    const api = ativoApi(QUATRO, async () => {
      await portao;
      return new HttpResponse(null, { status: 204 });
    });
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.dblClick(within(dialog).getByRole('button', { name: 'Desativar' }));

    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Salvando…' })).toBeDisabled());
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    liberar();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.estado.patches).toHaveLength(1);
  });

  it('Esc fecha a confirmação sem enviar nada', async () => {
    const api = ativoApi(QUATRO);
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.estado.patches).toHaveLength(0);
  });

  it('Esc na confirmação devolve o foco ao botão da linha que abriu o diálogo', async () => {
    server.use(...ativoApi(QUATRO).handlers);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Desativar Ana Cliente' })).toHaveFocus());
  });
});

/** API em memória do vínculo de um Cliente: detalhe, POST e DELETE. */
function vinculoApi(inicial: UsuarioObra[], opcoes: { post?: () => Response; del?: () => Response } = {}) {
  const estado = {
    obras: inicial,
    posts: [] as string[],
    deletes: [] as string[],
    detalhes: 0,
  };
  const handlers = [
    http.get(`${API}/users/${ID_CLIENTE}`, () => {
      estado.detalhes += 1;
      return HttpResponse.json(detalhe(CLIENTE, estado.obras));
    }),
    http.post(`${API}/users/${ID_CLIENTE}/obras/:obraId`, ({ params }) => {
      estado.posts.push(String(params.obraId));
      if (opcoes.post) return opcoes.post();
      const nova = OBRAS_TRES.find((o) => o.id === params.obraId);
      if (nova && !estado.obras.some((o) => o.id === nova.id)) {
        estado.obras = [...estado.obras, obraDoUsuario(nova.id, nova.nome)].sort((a, b) =>
          a.nome.localeCompare(b.nome),
        );
      }
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(`${API}/users/${ID_CLIENTE}/obras/:obraId`, ({ params }) => {
      estado.deletes.push(String(params.obraId));
      if (opcoes.del) return opcoes.del();
      estado.obras = estado.obras.filter((o) => o.id !== params.obraId);
      return new HttpResponse(null, { status: 204 });
    }),
  ];
  return { estado, handlers };
}

const abrirObras = async (nome = 'Ana Cliente') => {
  const u = user();
  await u.click(await screen.findByRole('button', { name: `Obras de ${nome}` }));
  const dialog = await screen.findByRole('dialog', { name: `Obras de ${nome}` });
  return { u, dialog };
};

describe('Gestão de usuários - obras do cliente', () => {
  it('o botão "Obras" só existe para perfil Cliente (nunca para Admin ou Master)', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');

    await screen.findByRole('table');
    expect(screen.getByRole('button', { name: 'Obras de Ana Cliente' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Obras de Ivo Inativo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Obras de Alice Admin' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Obras de Marcos Master' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Obras de / })).toHaveLength(2);
  });

  it('lista as obras vinculadas e o seletor só oferece as ainda não vinculadas (obras pedidas com pageSize=100)', async () => {
    const vinculo = vinculoApi([OBRA_VINCULADA_A]);
    const obras = obrasApi(OBRAS_TRES);
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obras.handler);
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    const lista = await within(dialog).findByRole('list', { name: 'Obras vinculadas' });
    expect(within(lista).getAllByRole('listitem')).toHaveLength(1);
    expect(lista).toHaveTextContent('Residencial Aurora');

    const seletor = await within(dialog).findByLabelText('Vincular a uma obra');
    const opcoes = within(seletor)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(opcoes).toEqual(['Selecione uma obra', 'Edifício Boa Vista', 'Galpão Central']);
    expect(obras.consultas[0]?.get('pageIndex')).toBe('0');
    expect(obras.consultas[0]?.get('pageSize')).toBe('100');
    expect(within(dialog).getByRole('button', { name: 'Vincular' })).toBeDisabled();
    // Nada de id cru na tela.
    expect(dialog.textContent).not.toMatch(/20000000-0000|10000000-0000/);
  });

  it('carregando: mostra o status enquanto o detalhe não chega', async () => {
    let liberar!: () => void;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      listaApi(QUATRO).handler,
      obrasApi(OBRAS_TRES).handler,
      http.get(`${API}/users/${ID_CLIENTE}`, async () => {
        await portao;
        return HttpResponse.json(detalhe(CLIENTE, []));
      }),
    );
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    expect(within(dialog).getByRole('status')).toHaveTextContent('Carregando obras do usuário');
    liberar();
    expect(await within(dialog).findByText('Nenhuma obra vinculada')).toBeInTheDocument();
  });

  it('vazio: cliente sem obras mostra a mensagem e o seletor com todas as obras', async () => {
    const vinculo = vinculoApi([]);
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    expect(await within(dialog).findByText('Nenhuma obra vinculada')).toBeInTheDocument();
    const seletor = await within(dialog).findByLabelText('Vincular a uma obra');
    expect(within(seletor).getAllByRole('option')).toHaveLength(4);
  });

  it('erro 500 no detalhe: mostra o código de suporte e "Tentar novamente" recarrega', async () => {
    server.use(
      listaApi(QUATRO).handler,
      obrasApi(OBRAS_TRES).handler,
      http.get(`${API}/users/${ID_CLIENTE}`, () =>
        HttpResponse.json({ requestId: 'req-detalhe-500', message: 'Erro interno.' }, { status: 500 }),
      ),
    );
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();

    const alerta = await within(dialog).findByRole('alert');
    expect(alerta).toHaveTextContent('Código para o suporte: req-detalhe-500');

    server.use(...vinculoApi([OBRA_VINCULADA_A]).handlers);
    await u.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(dialog).findByRole('list', { name: 'Obras vinculadas' })).toBeInTheDocument();
  });

  it('detalhe 404: mostra a mensagem de não encontrado com "Tentar novamente"', async () => {
    server.use(
      listaApi(QUATRO).handler,
      obrasApi(OBRAS_TRES).handler,
      http.get(`${API}/users/${ID_CLIENTE}`, () => new HttpResponse(null, { status: 404 })),
    );
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Não encontrado.');
  });

  it('vincular: POST na rota certa sem corpo, e a obra passa da lista do seletor para a das vinculadas', async () => {
    const vinculo = vinculoApi([OBRA_VINCULADA_A]);
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();

    const seletor = await within(dialog).findByLabelText('Vincular a uma obra');
    await u.selectOptions(seletor, OBRA_B);
    await u.click(within(dialog).getByRole('button', { name: 'Vincular' }));

    await waitFor(() => expect(vinculo.estado.posts).toEqual([OBRA_B]));
    const lista = await within(dialog).findByRole('list', { name: 'Obras vinculadas' });
    await waitFor(() => expect(within(lista).getAllByRole('listitem')).toHaveLength(2));
    expect(lista).toHaveTextContent('Edifício Boa Vista');
    await waitFor(() => {
      const opcoes = within(within(dialog).getByLabelText('Vincular a uma obra'))
        .getAllByRole('option')
        .map((o) => o.textContent);
      expect(opcoes).toEqual(['Selecione uma obra', 'Galpão Central']);
    });
  });

  it('quando todas as obras já estão vinculadas, avisa que não há outras para vincular', async () => {
    const todas = OBRAS_TRES.map((o) => obraDoUsuario(o.id, o.nome));
    server.use(listaApi(QUATRO).handler, ...vinculoApi(todas).handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    expect(await within(dialog).findByText('Não há outras obras para vincular.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Vincular' })).not.toBeInTheDocument();
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(3);
  });

  it('sistema sem nenhuma obra: avisa que não há obras para vincular', async () => {
    server.use(listaApi(QUATRO).handler, ...vinculoApi([]).handlers, obrasApi([]).handler);
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    expect(await within(dialog).findByText('Não há outras obras para vincular.')).toBeInTheDocument();
  });

  it('com mais de 100 obras avisa que o seletor mostra só as primeiras 100', async () => {
    const muitas = Array.from({ length: 100 }, (_, i) =>
      obra(`30000000-0000-0000-0000-${String(i).padStart(12, '0')}`, `Obra ${i}`),
    );
    server.use(listaApi(QUATRO).handler, ...vinculoApi([]).handlers, obrasApi(muitas, 130).handler);
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    expect(await within(dialog).findByText('Mostrando as primeiras 100 obras de 130.')).toBeInTheDocument();
    expect(within(await within(dialog).findByLabelText('Vincular a uma obra')).getAllByRole('option')).toHaveLength(
      101,
    );
  });

  it('com poucas obras não mostra o aviso de limite', async () => {
    server.use(listaApi(QUATRO).handler, ...vinculoApi([]).handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    await within(dialog).findByLabelText('Vincular a uma obra');
    expect(within(dialog).queryByText(/Mostrando as primeiras/)).not.toBeInTheDocument();
  });

  it('vincular com 404 (obra ou usuário sumiu) mostra a mensagem de não encontrado', async () => {
    const vinculo = vinculoApi([], { post: () => new HttpResponse(null, { status: 404 }) });
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();

    await u.selectOptions(await within(dialog).findByLabelText('Vincular a uma obra'), OBRA_C);
    await u.click(within(dialog).getByRole('button', { name: 'Vincular' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Usuário ou obra não encontrado. Feche e atualize a página.',
    );
  });

  it('vincular com 500 mostra o código de suporte', async () => {
    const vinculo = vinculoApi([], {
      post: () => HttpResponse.json({ requestId: 'req-vinc-500', message: 'Erro interno.' }, { status: 500 }),
    });
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();

    await u.selectOptions(await within(dialog).findByLabelText('Vincular a uma obra'), OBRA_C);
    await u.click(within(dialog).getByRole('button', { name: 'Vincular' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Código para o suporte: req-vinc-500');
  });

  it('desvincular pede confirmação, só então envia o DELETE e a obra sai da lista e volta ao seletor', async () => {
    const vinculo = vinculoApi([OBRA_VINCULADA_A, obraDoUsuario(OBRA_B, 'Edifício Boa Vista')]);
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();

    await u.click(await within(dialog).findByRole('button', { name: 'Desvincular Residencial Aurora' }));

    expect(within(dialog).getByText('Desvincular Residencial Aurora?')).toBeInTheDocument();
    expect(within(dialog).getByText('Ana Cliente deixa de ver esta obra.')).toBeInTheDocument();
    expect(vinculo.estado.deletes).toHaveLength(0);

    await u.click(within(dialog).getByRole('button', { name: 'Desvincular' }));

    await waitFor(() => expect(vinculo.estado.deletes).toEqual([OBRA_A]));
    await waitFor(() => expect(within(dialog).queryByText('Desvincular Residencial Aurora?')).not.toBeInTheDocument());
    const lista = await within(dialog).findByRole('list', { name: 'Obras vinculadas' });
    await waitFor(() => expect(within(lista).getAllByRole('listitem')).toHaveLength(1));
    expect(lista).not.toHaveTextContent('Residencial Aurora');
    await waitFor(() =>
      expect(
        within(within(dialog).getByLabelText('Vincular a uma obra'))
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual(['Selecione uma obra', 'Residencial Aurora', 'Galpão Central']),
    );
  });

  it('cancelar a confirmação de desvínculo não envia nada', async () => {
    const vinculo = vinculoApi([OBRA_VINCULADA_A]);
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();

    await u.click(await within(dialog).findByRole('button', { name: 'Desvincular Residencial Aurora' }));
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(within(dialog).queryByText('Desvincular Residencial Aurora?')).not.toBeInTheDocument();
    expect(vinculo.estado.deletes).toHaveLength(0);
    expect(within(dialog).getByRole('list', { name: 'Obras vinculadas' })).toHaveTextContent('Residencial Aurora');
  });

  it('desvincular com 404 (vínculo já não existe) mostra a mensagem de não encontrado', async () => {
    const vinculo = vinculoApi([OBRA_VINCULADA_A], { del: () => new HttpResponse(null, { status: 404 }) });
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();

    await u.click(await within(dialog).findByRole('button', { name: 'Desvincular Residencial Aurora' }));
    await u.click(within(dialog).getByRole('button', { name: 'Desvincular' }));

    // A faixa de confirmação também é um alert: espera pelo texto final, não pelo primeiro alert.
    expect(
      await within(dialog).findByText('Usuário ou obra não encontrado. Feche e atualize a página.'),
    ).toBeInTheDocument();
  });

  it('desvincular com 500 mostra o código de suporte e mantém a obra na lista', async () => {
    const vinculo = vinculoApi([OBRA_VINCULADA_A], {
      del: () => HttpResponse.json({ requestId: 'req-desv-500', message: 'Erro interno.' }, { status: 500 }),
    });
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();

    await u.click(await within(dialog).findByRole('button', { name: 'Desvincular Residencial Aurora' }));
    await u.click(within(dialog).getByRole('button', { name: 'Desvincular' }));

    expect(await within(dialog).findByText('Código para o suporte: req-desv-500')).toBeInTheDocument();
    expect(within(dialog).getByRole('list', { name: 'Obras vinculadas' })).toHaveTextContent('Residencial Aurora');
  });

  it('erro ao carregar as obras do seletor: mostra o código de suporte sem esconder as vinculadas', async () => {
    server.use(
      listaApi(QUATRO).handler,
      ...vinculoApi([OBRA_VINCULADA_A]).handlers,
      http.get(`${API}/obras`, () =>
        HttpResponse.json({ requestId: 'req-obras-500', message: 'Erro interno.' }, { status: 500 }),
      ),
    );
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    expect(await within(dialog).findByRole('list', { name: 'Obras vinculadas' })).toHaveTextContent(
      'Residencial Aurora',
    );
    expect(await within(dialog).findByText('Código para o suporte: req-obras-500')).toBeInTheDocument();
  });

  it('nome de obra e de usuário com HTML aparecem como texto', async () => {
    const perigosa = '<script>alert(1)</script><img src=x onerror=alert(2)>';
    const vinculo = vinculoApi([obraDoUsuario(OBRA_A, perigosa)]);
    server.use(listaApi(QUATRO).handler, ...vinculo.handlers, obrasApi([obra(OBRA_B, '<b>negrito</b>')]).handler);
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirObras();

    const lista = await within(dialog).findByRole('list', { name: 'Obras vinculadas' });
    expect(within(lista).getByText(perigosa)).toBeInTheDocument();
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.querySelector('script')).toBeNull();
    const seletor = await within(dialog).findByLabelText('Vincular a uma obra');
    expect(within(seletor).getByRole('option', { name: '<b>negrito</b>' })).toBeInTheDocument();
    expect(dialog.querySelector('b')).toBeNull();
  });

  it('Esc fecha o diálogo de obras', async () => {
    server.use(listaApi(QUATRO).handler, ...vinculoApi([OBRA_VINCULADA_A]).handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();
    await within(dialog).findByRole('list', { name: 'Obras vinculadas' });

    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Esc no diálogo de obras devolve o foco ao botão "Obras" da linha', async () => {
    server.use(listaApi(QUATRO).handler, ...vinculoApi([OBRA_VINCULADA_A]).handlers, obrasApi(OBRAS_TRES).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirObras();
    await within(dialog).findByRole('list', { name: 'Obras vinculadas' });

    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Obras de Ana Cliente' })).toHaveFocus());
  });
});
