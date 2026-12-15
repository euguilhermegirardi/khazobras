import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { PRESTADORES_TRES, prestadoresApi, ROTA } from '@/test/prestadores';
import { server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir() {
  const api = prestadoresApi(PRESTADORES_TRES);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('Prestadores - foco ao fechar os diálogos', () => {
  it('adicionar: Esc, Cancelar e salvar devolvem o foco ao botão "Adicionar"', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Adicionar' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Adicionar prestador' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Adicionar prestador' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Adicionar prestador' });
    await u.type(within(dialog).getByLabelText('Nome'), 'Gesseiro Lima');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar prestador' }));
    await semDialogo();
    expect(await screen.findByText('Prestador adicionado.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('editar: Esc, Cancelar e salvar devolvem o foco ao botão "Editar" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Editar Carlos Pedreiro' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Editar prestador' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Editar prestador' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Editar prestador' });
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await semDialogo();
    expect(await screen.findByText('Prestador atualizado.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
    expect(screen.getByRole('button', { name: 'Editar João Ajudante' })).not.toHaveFocus();
  });

  it('remover: Esc e Cancelar devolvem o foco ao botão "Remover" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Remover João Ajudante' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Remover prestador' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    const dialog = await screen.findByRole('dialog', { name: 'Remover prestador' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('remover e confirmar: a linha some, o foco não fica preso fora da página e o teclado segue funcionando', async () => {
    await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover João Ajudante' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover prestador' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await semDialogo();
    expect(await screen.findByText('Prestador removido.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Remover João Ajudante' })).not.toBeInTheDocument(),
    );
    expect(document.body.contains(document.activeElement)).toBe(true);
    await u.tab();
    expect(document.body.contains(document.activeElement)).toBe(true);
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
  });
});
