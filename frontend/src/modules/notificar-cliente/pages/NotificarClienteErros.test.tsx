import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { ANA, CAMINHO_ENVIO, destinatariosApi, envioComErro, ROTA } from '@/test/notificarCliente';
import { server } from '@/test/server';

const user = () => userEvent.setup();

const caixa = (rotulo: string) => screen.getByRole('checkbox', { name: rotulo });

/** Abre a tela, marca Financeiro e Projetos e abre a confirmação. */
async function abrirConfirmacao() {
  renderApp(ROTA, 'Admin');
  await screen.findByRole('list', { name: 'Clientes que vão receber o aviso' });
  const u = user();
  await u.click(caixa('Financeiro'));
  await u.click(caixa('Projetos'));
  await u.click(screen.getByRole('button', { name: 'Notificar cliente' }));
  const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
  return { u, dialog };
}

/** Sem retry o rodapé troca "Cancelar" por "Fechar"; o X do canto tem o mesmo nome, por isso o escopo no rodapé. */
async function fecharPeloRodape(u: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
  expect(within(dialog).getAllByRole('button', { name: 'Fechar' })).toHaveLength(2);
  const rodape = dialog.querySelector('[data-slot="dialog-footer"]') as HTMLElement;
  expect(within(rodape).queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
  await u.click(within(rodape).getByRole('button', { name: 'Fechar' }));
}

const selecaoPreservada = () => {
  expect(caixa('Financeiro')).toBeChecked();
  expect(caixa('Projetos')).toBeChecked();
  expect(caixa('Dashboard')).not.toBeChecked();
};

describe('Notificar cliente - erros no envio', () => {
  it('409 mostra o texto fixo, sem "Tentar novamente", e a seleção é preservada', async () => {
    const envio = envioComErro(409, { message: 'Texto do servidor que não deve aparecer.' });
    server.use(destinatariosApi([ANA]).handler, envio.handler);
    const { u, dialog } = await abrirConfirmacao();

    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));

    expect(await within(dialog).findByText('Esta obra não tem cliente ativo vinculado.')).toBeInTheDocument();
    expect(within(dialog).queryByText(/Texto do servidor/)).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Enviar aviso' })).not.toBeInTheDocument();
    expect(envio.chamadas).toBe(1);

    await fecharPeloRodape(u, dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    selecaoPreservada();
  });

  it('400 mostra mensagem clara de módulos inválidos, sem retry, e preserva a seleção', async () => {
    server.use(destinatariosApi([ANA]).handler, envioComErro(400, { errors: { Modulos: ['x'] } }).handler);
    const { u, dialog } = await abrirConfirmacao();

    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));

    expect(await within(dialog).findByText(/Os módulos escolhidos não são válidos/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    await fecharPeloRodape(u, dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    selecaoPreservada();
  });

  it('404 diz que a obra não foi encontrada, sem retry, e preserva a seleção', async () => {
    server.use(destinatariosApi([ANA]).handler, envioComErro(404).handler);
    const { u, dialog } = await abrirConfirmacao();

    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));

    expect(await within(dialog).findByText('Obra não encontrada. Atualize a página.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    await fecharPeloRodape(u, dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    selecaoPreservada();
  });

  it('403 diz que não há permissão, sem retry, e preserva a seleção', async () => {
    server.use(destinatariosApi([ANA]).handler, envioComErro(403).handler);
    const { u, dialog } = await abrirConfirmacao();

    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));

    expect(await within(dialog).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    await fecharPeloRodape(u, dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    selecaoPreservada();
  });

  it('500 mostra o código de suporte e "Tentar novamente" reenvia o mesmo corpo; o sucesso limpa a seleção', async () => {
    const corpos: unknown[] = [];
    let falhar = true;
    server.use(
      destinatariosApi([ANA]).handler,
      http.post(CAMINHO_ENVIO, async ({ request }) => {
        corpos.push(await request.json());
        return falhar
          ? HttpResponse.json({ requestId: 'req-envio-500', message: 'Erro interno do servidor.' }, { status: 500 })
          : HttpResponse.json({ enviadas: 1 }, { status: 201 });
      }),
    );
    const { u, dialog } = await abrirConfirmacao();

    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));

    expect(await within(dialog).findByText('Código para o suporte: req-envio-500')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Tentar novamente' })).toBeEnabled();
    expect(screen.getByRole('dialog', { name: 'Notificar cliente' })).toBeInTheDocument();

    falhar = false;
    await u.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Aviso enviado a 1 cliente.')).toBeInTheDocument();
    expect(corpos).toEqual([{ modulos: ['financeiro', 'projetos'] }, { modulos: ['financeiro', 'projetos'] }]);
    expect(caixa('Financeiro')).not.toBeChecked();
  });

  it('o 500 preserva a seleção ao fechar o diálogo', async () => {
    server.use(
      destinatariosApi([ANA]).handler,
      envioComErro(500, { requestId: 'req-x', message: 'Erro interno do servidor.' }).handler,
    );
    const { u, dialog } = await abrirConfirmacao();

    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    await within(dialog).findByText('Código para o suporte: req-x');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    selecaoPreservada();
  });

  it('falha de rede mostra mensagem em português com "Tentar novamente" e preserva a seleção', async () => {
    server.use(
      destinatariosApi([ANA]).handler,
      http.post(CAMINHO_ENVIO, () => HttpResponse.error()),
    );
    const { u, dialog } = await abrirConfirmacao();

    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));

    expect(await within(dialog).findByText('Não foi possível conectar ao servidor.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Tentar novamente' })).toBeEnabled();
    expect(within(dialog).queryByText(/Código para o suporte/)).not.toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    selecaoPreservada();
  });

  it('depois de um erro o botão é liberado: Esc fecha o diálogo e o foco volta ao botão que abriu', async () => {
    server.use(destinatariosApi([ANA]).handler, envioComErro(409, { message: 'x' }).handler);
    const { u, dialog } = await abrirConfirmacao();

    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    await within(dialog).findByText('Esta obra não tem cliente ativo vinculado.');
    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notificar cliente' })).toHaveFocus());
  });

  it('depois de um 409 a lista de destinatários é revalidada (novo GET), pois pode ter mudado', async () => {
    const destinatarios = destinatariosApi([ANA]);
    server.use(destinatarios.handler, envioComErro(409, { message: 'x' }).handler);
    const { u, dialog } = await abrirConfirmacao();
    expect(destinatarios.chamadas).toBe(1);

    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    await within(dialog).findByText('Esta obra não tem cliente ativo vinculado.');

    await waitFor(() => expect(destinatarios.chamadas).toBe(2));
  });
});
