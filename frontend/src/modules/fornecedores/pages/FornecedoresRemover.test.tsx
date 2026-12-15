import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { CIMENTO, erro500, FORNECEDORES_TRES, fornecedoresApi, MADEIREIRA, ROTA } from '@/test/fornecedores';

const user = () => userEvent.setup();

async function abrir() {
  const api = fornecedoresApi(FORNECEDORES_TRES);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirRemocao(u: ReturnType<typeof user>, nome: string) {
  await u.click(screen.getByRole('button', { name: `Remover ${nome}` }));
  return screen.findByRole('dialog', { name: 'Remover fornecedor' });
}

describe('Fornecedores - remover', () => {
  it('abrir a confirmação não chama o DELETE; o aviso diz que é definitivo e sugere Inativo', async () => {
    const api = await abrir();
    const dialog = await abrirRemocao(user(), CIMENTO.nome);

    expect(dialog).toHaveTextContent(`Remover ${CIMENTO.nome}?`);
    expect(dialog).toHaveTextContent('definitiva');
    expect(dialog).toHaveTextContent('Inativo');
    expect(api.deletes).toHaveLength(0);
  });

  it('cancelar fecha sem DELETE e a lista segue igual', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, CIMENTO.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.deletes).toHaveLength(0);
    expect(screen.getByText(CIMENTO.nome)).toBeInTheDocument();
  });

  it('confirmar: DELETE do id certo (204), avisa, a linha some e o cartão de ativos cai', async () => {
    const api = await abrir();
    const u = user();
    const cartao = () => screen.getByText('Fornecedores ativos').nextElementSibling;
    await waitFor(() => expect(cartao()).toHaveTextContent('2'));
    const dialog = await abrirRemocao(u, CIMENTO.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Fornecedor removido.')).toBeInTheDocument();
    expect(api.deletes).toEqual([CIMENTO.id]);
    await waitFor(() => expect(screen.queryByText(CIMENTO.nome)).not.toBeInTheDocument());
    await waitFor(() => expect(cartao()).toHaveTextContent('1'));
  });

  it('remover o último fornecedor leva ao estado vazio com o botão de adicionar', async () => {
    const api = fornecedoresApi([MADEIREIRA]);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();
    const dialog = await abrirRemocao(u, MADEIREIRA.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await screen.findByText('Nenhum fornecedor cadastrado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar fornecedor' })).toBeInTheDocument();
  });

  it('404 (já removido por outra pessoa): mensagem no diálogo, que fica aberto, e a lista é recarregada', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, MADEIREIRA.nome);
    const antes = api.gets;
    api.definir([CIMENTO]);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(
      await within(dialog).findByText(
        'Fornecedor não encontrado: ele já pode ter sido removido. Feche e confira a lista.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Remover fornecedor' })).toBeInTheDocument();
    expect(screen.queryByText('Fornecedor removido.')).not.toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: `Remover ${MADEIREIRA.nome}` })).not.toBeInTheDocument(),
    );
  });

  it('500: mensagem com o código do suporte no diálogo; nada é removido da tela; dá para tentar de novo', async () => {
    await abrir();
    let falhar = true;
    server.use(
      http.delete(`${API}/fornecedores/:id`, () =>
        falhar ? erro500('req-forn-del') : new Response(null, { status: 204 }),
      ),
    );
    const u = user();
    const dialog = await abrirRemocao(u, CIMENTO.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    expect(await within(dialog).findByText('Código para o suporte: req-forn-del')).toBeInTheDocument();
    expect(screen.getByText(CIMENTO.nome)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Remover' })).toBeEnabled();

    falhar = false;
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    expect(await screen.findByText('Fornecedor removido.')).toBeInTheDocument();
  });
});
