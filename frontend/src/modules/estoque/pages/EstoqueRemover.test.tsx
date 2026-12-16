import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  AREIA,
  CIMENTO,
  erro500,
  estoqueApi,
  HISTORICO_CIMENTO,
  ITENS_TRES,
  MSG_COM_MOVIMENTACOES,
  ROTA,
  TINTA,
} from '@/test/estoque';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir(lista = ITENS_TRES) {
  const api = estoqueApi(lista, { [CIMENTO.id]: HISTORICO_CIMENTO });
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirRemocao(u: ReturnType<typeof user>, nome: string) {
  await u.click(screen.getByRole('button', { name: `Remover ${nome}` }));
  return screen.findByRole('dialog', { name: 'Remover item' });
}

const cartao = () => screen.getByText('Itens em estoque').nextElementSibling;

describe('Estoque - remover item', () => {
  it('abrir a confirmação não chama o DELETE; o aviso diz que é definitivo e que item com movimentações não sai', async () => {
    const api = await abrir();
    const dialog = await abrirRemocao(user(), TINTA.nome);

    expect(dialog).toHaveTextContent(`Remover ${TINTA.nome} desta obra?`);
    expect(dialog).toHaveTextContent('definitiva');
    expect(dialog).toHaveTextContent('movimentações não podem ser removidos');
    expect(api.deletes).toHaveLength(0);
  });

  it('cancelar fecha sem DELETE e a lista segue igual', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, TINTA.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.deletes).toHaveLength(0);
    expect(screen.getByText(TINTA.nome)).toBeInTheDocument();
  });

  it('confirmar (item sem movimentações): DELETE do id certo (204), avisa, a linha some e o cartão cai', async () => {
    const api = await abrir();
    const u = user();
    await waitFor(() => expect(cartao()).toHaveTextContent(/^3$/));
    const dialog = await abrirRemocao(u, TINTA.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Item removido.')).toBeInTheDocument();
    expect(api.deletes).toEqual([TINTA.id]);
    await waitFor(() => expect(screen.queryByText(TINTA.nome)).not.toBeInTheDocument());
    await waitFor(() => expect(cartao()).toHaveTextContent(/^2$/));
  });

  it('remover o último item leva ao estado vazio com o botão de adicionar', async () => {
    const api = estoqueApi([TINTA]);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();
    const dialog = await abrirRemocao(u, TINTA.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await screen.findByText('Nenhum item em estoque nesta obra')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Adicionar item' }).length).toBeGreaterThan(0);
  });

  it('409 (item com movimentações): a mensagem da API fica DENTRO do diálogo, que continua aberto; o item permanece', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, CIMENTO.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await within(dialog).findByText(MSG_COM_MOVIMENTACOES)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Remover item' })).toBeInTheDocument();
    expect(screen.queryByText('Item removido.')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Remover' })).toBeEnabled();
    expect(api.deletes).toEqual([CIMENTO.id]);
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText(CIMENTO.nome)).toBeInTheDocument();
  });

  it('404 (já removido por outra pessoa): mensagem no diálogo, que fica aberto, e a lista é recarregada', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, AREIA.nome);
    const antes = api.gets;
    api.definir([CIMENTO, TINTA]);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(
      await within(dialog).findByText('Item não encontrado: ele já pode ter sido removido. Feche e confira a lista.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Remover item' })).toBeInTheDocument();
    expect(screen.queryByText('Item removido.')).not.toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: `Remover ${AREIA.nome}` })).not.toBeInTheDocument(),
    );
  });

  it('500: código do suporte no diálogo; nada some da tela; dá para tentar de novo', async () => {
    await abrir();
    let falhar = true;
    server.use(
      http.delete(`${API}/obras/:obraId/estoque/itens/:id`, () =>
        falhar ? erro500('req-estoque-del') : new HttpResponse(null, { status: 204 }),
      ),
    );
    const u = user();
    const dialog = await abrirRemocao(u, TINTA.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    expect(await within(dialog).findByText('Código para o suporte: req-estoque-del')).toBeInTheDocument();
    expect(screen.getByText(TINTA.nome)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Remover' })).toBeEnabled();

    falhar = false;
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    expect(await screen.findByText('Item removido.')).toBeInTheDocument();
  });
});
