import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { CARLOS, erro500, JOAO, MARCOS, OBRA_ID, PRESTADORES_TRES, prestadoresApi, ROTA } from '@/test/prestadores';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir() {
  const api = prestadoresApi(PRESTADORES_TRES);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirRemocao(u: ReturnType<typeof user>, nome: string) {
  await u.click(screen.getByRole('button', { name: `Remover ${nome}` }));
  return screen.findByRole('dialog', { name: 'Remover prestador' });
}

const cartao = () => screen.getByText('Total contratado').nextElementSibling;

describe('Prestadores - remover', () => {
  it('abrir a confirmação não chama o DELETE; o aviso diz que é definitivo e NÃO sugere "Inativo"', async () => {
    const api = await abrir();
    const dialog = await abrirRemocao(user(), CARLOS.nome);

    expect(dialog).toHaveTextContent(`Remover ${CARLOS.nome} desta obra?`);
    expect(dialog).toHaveTextContent('definitiva');
    expect(dialog).not.toHaveTextContent(/inativ/i);
    expect(api.deletes).toHaveLength(0);
  });

  it('cancelar fecha sem DELETE e a lista segue igual', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, CARLOS.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.deletes).toHaveLength(0);
    expect(screen.getByText(CARLOS.nome)).toBeInTheDocument();
  });

  it('confirmar: DELETE do id certo na obra da rota (204), avisa, a linha some e o total cai', async () => {
    const api = await abrir();
    const u = user();
    await waitFor(() => expect(cartao()).toHaveTextContent('R$ 37.301,40'));
    const dialog = await abrirRemocao(u, CARLOS.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Prestador removido.')).toBeInTheDocument();
    expect(api.deletes).toEqual([CARLOS.id]);
    expect(api.obras[api.obras.length - 1] ?? OBRA_ID).toBe(OBRA_ID);
    await waitFor(() => expect(screen.queryByText(CARLOS.nome)).not.toBeInTheDocument());
    await waitFor(() => expect(cartao()).toHaveTextContent('R$ 22.300,90'));
  });

  it('remover o último prestador leva ao estado vazio com o botão de adicionar', async () => {
    const api = prestadoresApi([JOAO]);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();
    const dialog = await abrirRemocao(u, JOAO.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await screen.findByText('Nenhum prestador cadastrado nesta obra')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar prestador' })).toBeInTheDocument();
  });

  it('404 (já removido por outra pessoa): mensagem no diálogo, que fica aberto, e a lista é recarregada', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, MARCOS.nome);
    const antes = api.gets;
    api.definir([CARLOS, JOAO]);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(
      await within(dialog).findByText(
        'Prestador não encontrado: ele já pode ter sido removido. Feche e confira a lista.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Remover prestador' })).toBeInTheDocument();
    expect(screen.queryByText('Prestador removido.')).not.toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: `Remover ${MARCOS.nome}` })).not.toBeInTheDocument(),
    );
  });

  it('500: mensagem com o código do suporte no diálogo; nada some da tela; dá para tentar de novo', async () => {
    await abrir();
    let falhar = true;
    server.use(
      http.delete(`${API}/obras/:obraId/prestadores/:id`, () =>
        falhar ? erro500('req-prest-del') : new Response(null, { status: 204 }),
      ),
    );
    const u = user();
    const dialog = await abrirRemocao(u, CARLOS.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    expect(await within(dialog).findByText('Código para o suporte: req-prest-del')).toBeInTheDocument();
    expect(screen.getByText(CARLOS.nome)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Remover' })).toBeEnabled();

    falhar = false;
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    expect(await screen.findByText('Prestador removido.')).toBeInTheDocument();
  });
});
