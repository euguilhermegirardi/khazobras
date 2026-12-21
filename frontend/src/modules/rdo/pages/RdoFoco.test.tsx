import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { rdoApi, RDOS_TRES, ROTA } from '@/test/rdo';
import { server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir() {
  server.use(...rdoApi(RDOS_TRES).handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
}

const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('RDO - foco ao fechar os diálogos', () => {
  it('novo: Esc, Cancelar e salvar devolvem o foco ao botão "Novo RDO"', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Novo RDO' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Novo RDO' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Novo RDO' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Novo RDO' });
    fireEvent.change(within(dialog).getByLabelText('Condição de trabalho'), { target: { value: 'normal' } });
    fireEvent.change(within(dialog).getByLabelText('Clima da manhã'), { target: { value: 'sol' } });
    fireEvent.change(within(dialog).getByLabelText('Clima da tarde'), { target: { value: 'sol' } });
    fireEvent.change(within(dialog).getByLabelText('Serviços executados'), { target: { value: 'Limpeza.' } });
    await u.click(within(dialog).getByRole('button', { name: 'Registrar RDO' }));
    await semDialogo();
    expect(await screen.findByText('RDO registrado.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('editar: Esc, Cancelar e salvar devolvem o foco ao botão "Editar" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Editar RDO de 17/12/2026' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Editar RDO' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Editar RDO' });
    await u.click(await within(dialog).findByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Editar RDO' });
    await u.click(await within(dialog).findByRole('button', { name: 'Salvar alterações' }));
    await semDialogo();
    expect(await screen.findByText('RDO atualizado.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
    expect(screen.getByRole('button', { name: 'Editar RDO de 18/12/2026' })).not.toHaveFocus();
  });

  it('ver: Esc e "Fechar" devolvem o foco ao botão "Ver" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Ver RDO de 16/12/2026' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'RDO de 16/12/2026' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    const dialog = await screen.findByRole('dialog', { name: 'RDO de 16/12/2026' });
    const fechar = within(dialog)
      .getAllByRole('button', { name: 'Fechar' })
      .find((b) => b.textContent === 'Fechar') as HTMLElement;
    await u.click(fechar);
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('remover: Esc e Cancelar devolvem o foco ao botão "Remover" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Remover RDO de 16/12/2026' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Remover RDO' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    const dialog = await screen.findByRole('dialog', { name: 'Remover RDO' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('remover e confirmar: a linha some e o foco não fica preso fora da página', async () => {
    await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover RDO de 16/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover RDO' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await semDialogo();
    expect(await screen.findByText('RDO removido.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Remover RDO de 16/12/2026' })).not.toBeInTheDocument(),
    );
    expect(document.body.contains(document.activeElement)).toBe(true);
    await u.tab();
    expect(document.body.contains(document.activeElement)).toBe(true);
    expect(screen.getByRole('button', { name: 'Novo RDO' })).toBeInTheDocument();
  });
});
