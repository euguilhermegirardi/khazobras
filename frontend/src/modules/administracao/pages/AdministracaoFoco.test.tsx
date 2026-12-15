import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { empresaGet, EQUIPE_TRES, equipeApi, ROTA } from '@/test/administracao';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir() {
  const api = equipeApi(EQUIPE_TRES);
  server.use(empresaGet(), ...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('Administração - foco ao fechar os diálogos da equipe', () => {
  it('adicionar: Esc, Cancelar e salvar devolvem o foco ao botão "Adicionar colaborador"', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Adicionar colaborador' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Adicionar colaborador' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Adicionar colaborador' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Adicionar colaborador' });
    await u.type(within(dialog).getByLabelText('Nome'), 'Carlos Lima');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));
    await semDialogo();
    expect(await screen.findByText('Colaborador adicionado.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('editar: Esc, Cancelar e salvar devolvem o foco ao botão "Editar" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Editar João Silva' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Editar colaborador' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Editar colaborador' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Editar colaborador' });
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await semDialogo();
    expect(await screen.findByText('Colaborador atualizado.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
    expect(screen.getByRole('button', { name: 'Editar Pedro Alves' })).not.toHaveFocus();
  });

  it('remover: Esc e Cancelar devolvem o foco ao botão "Remover" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Remover Maria Souza' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Remover colaborador' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    const dialog = await screen.findByRole('dialog', { name: 'Remover colaborador' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('remover e confirmar: a linha some, o foco não fica preso num nó fora da página e o teclado segue funcionando', async () => {
    await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover Maria Souza' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover colaborador' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await semDialogo();
    expect(await screen.findByText('Colaborador removido.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remover Maria Souza' })).not.toBeInTheDocument());
    expect(document.body.contains(document.activeElement)).toBe(true);
    await u.tab();
    expect(document.body.contains(document.activeElement)).toBe(true);
    expect(screen.getByRole('button', { name: 'Adicionar colaborador' })).toBeInTheDocument();
  });
});
