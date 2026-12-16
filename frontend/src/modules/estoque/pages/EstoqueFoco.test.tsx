import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { CIMENTO, estoqueApi, HISTORICO_CIMENTO, ITENS_TRES, ROTA, TINTA } from '@/test/estoque';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir() {
  const api = estoqueApi(ITENS_TRES, { [CIMENTO.id]: HISTORICO_CIMENTO });
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('Estoque - foco ao fechar os diálogos', () => {
  it('adicionar item: Esc, Cancelar e salvar devolvem o foco ao botão "Adicionar item"', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Adicionar item' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Adicionar item' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Adicionar item' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Adicionar item' });
    fireEvent.change(within(dialog).getByLabelText('Nome'), { target: { value: 'Pedra' } });
    fireEvent.change(within(dialog).getByLabelText('Unidade'), { target: { value: 'm³' } });
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar item' }));
    await semDialogo();
    expect(await screen.findByText(/Item adicionado/)).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('editar item: Esc, Cancelar e salvar devolvem o foco ao "Editar" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Editar Cimento CP-II' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Editar item' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Editar item' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Editar item' });
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await semDialogo();
    expect(await screen.findByText('Item atualizado.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
    expect(screen.getByRole('button', { name: 'Editar Tinta acrílica branca 18 L' })).not.toHaveFocus();
  });

  it('registrar movimentação: Esc, Cancelar e salvar devolvem o foco ao botão da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Registrar movimentação de Cimento CP-II' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Registrar movimentação' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Registrar movimentação' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Registrar movimentação' });
    fireEvent.change(within(dialog).getByLabelText(/^Quantidade/), { target: { value: '5' } });
    await u.click(within(dialog).getByRole('button', { name: 'Registrar' }));
    await semDialogo();
    expect(await screen.findByText('Entrada registrada. Saldo: 125 saco')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('histórico: Esc e Fechar devolvem o foco ao botão "Histórico" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Histórico de Cimento CP-II' });

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Histórico de Cimento CP-II' });
    await within(dialog).findByRole('table');
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Histórico de Cimento CP-II' });
    // Há dois "Fechar" (o botão do rodapé e o X do canto); o do rodapé vem primeiro no DOM.
    await u.click(within(dialog).getAllByRole('button', { name: 'Fechar' })[0] as HTMLElement);
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('remover: Esc e Cancelar devolvem o foco ao botão "Remover" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: `Remover ${TINTA.nome}` });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Remover item' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    const dialog = await screen.findByRole('dialog', { name: 'Remover item' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('remover e confirmar: a linha some, o foco não fica preso fora da página e o teclado segue funcionando', async () => {
    await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: `Remover ${TINTA.nome}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover item' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await semDialogo();
    expect(await screen.findByText('Item removido.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: `Remover ${TINTA.nome}` })).not.toBeInTheDocument(),
    );
    expect(document.body.contains(document.activeElement)).toBe(true);
    await u.tab();
    expect(document.body.contains(document.activeElement)).toBe(true);
  });
});
