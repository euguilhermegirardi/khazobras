import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { CASA, erro500, OPORTUNIDADES, pipelineApi, ROTA, SILVA } from '@/test/pipeline';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir(lista = OPORTUNIDADES) {
  const api = pipelineApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirRemocao(u: ReturnType<typeof user>, nome: string) {
  await u.click(screen.getByRole('button', { name: `Remover ${nome}` }));
  return screen.findByRole('dialog', { name: 'Remover oportunidade' });
}

const kpi = (rotulo: string) => screen.getByText(rotulo).nextElementSibling as HTMLElement;
const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('Pipeline - remover oportunidade', () => {
  it('abrir a confirmação não chama o DELETE; o aviso cita o nome e diz que é definitivo', async () => {
    const api = await abrir();
    const dialog = await abrirRemocao(user(), SILVA.nomeClientePotencial);

    expect(dialog).toHaveTextContent('Remover Reforma Silva do pipeline?');
    expect(dialog).toHaveTextContent('definitiva');
    expect(api.deletes).toHaveLength(0);
  });

  it('cancelar fecha sem DELETE e a lista segue igual', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, SILVA.nomeClientePotencial);

    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await semDialogo();
    expect(api.deletes).toHaveLength(0);
    expect(screen.getByText(SILVA.nomeClientePotencial)).toBeInTheDocument();
  });

  it('confirmar: DELETE do id certo (204), avisa, a linha some e os indicadores caem', async () => {
    const api = await abrir();
    const u = user();
    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^3$/));
    const dialog = await abrirRemocao(u, SILVA.nomeClientePotencial);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await semDialogo();
    expect(await screen.findByText('Oportunidade removida.')).toBeInTheDocument();
    expect(api.deletes).toEqual([SILVA.id]);
    await waitFor(() => expect(screen.queryByText(SILVA.nomeClientePotencial)).not.toBeInTheDocument());
    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^2$/));
    expect(kpi('Valor em aberto')).toHaveTextContent(/^R\$\s0,00$/);
  });

  it('remover a última leva ao estado vazio com o botão de adicionar', async () => {
    await abrir([CASA]);
    const u = user();
    const dialog = await abrirRemocao(u, CASA.nomeClientePotencial);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await screen.findByText('Nenhuma oportunidade no pipeline')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Adicionar oportunidade' }).length).toBeGreaterThan(0);
  });

  it('enquanto remove: botões travados, e um segundo clique não manda outro DELETE', async () => {
    const api = await abrir();
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.delete(`${API}/pipeline/:id`, async ({ params }) => {
        api.deletes.push(String(params.id));
        await portao;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const u = user();
    const dialog = await abrirRemocao(u, SILVA.nomeClientePotencial);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    const removendo = await within(dialog).findByRole('button', { name: 'Removendo…' });
    expect(removendo).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    liberar();

    await semDialogo();
    expect(api.deletes).toEqual([SILVA.id]);
  });

  it('404 (já removida por outra pessoa): mensagem no diálogo, que fica aberto, e a lista é recarregada', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, CASA.nomeClientePotencial);
    const antes = api.gets;
    api.definir(OPORTUNIDADES.filter((o) => o.id !== CASA.id));

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(
      await within(dialog).findByText(
        'Oportunidade não encontrada: ela já pode ter sido removida. Feche e confira a lista.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Remover oportunidade' })).toBeInTheDocument();
    expect(screen.queryByText('Oportunidade removida.')).not.toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: `Remover ${CASA.nomeClientePotencial}` })).not.toBeInTheDocument(),
    );
  });

  it('500: código do suporte no diálogo; nada some da tela; dá para tentar de novo', async () => {
    await abrir();
    let falhar = true;
    server.use(
      http.delete(`${API}/pipeline/:id`, () =>
        falhar ? erro500('req-pipeline-del') : new HttpResponse(null, { status: 204 }),
      ),
    );
    const u = user();
    const dialog = await abrirRemocao(u, SILVA.nomeClientePotencial);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    expect(await within(dialog).findByText('Código para o suporte: req-pipeline-del')).toBeInTheDocument();
    expect(screen.getByText(SILVA.nomeClientePotencial)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Remover' })).toBeEnabled();

    falhar = false;
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    expect(await screen.findByText('Oportunidade removida.')).toBeInTheDocument();
  });

  it('foco: Esc e Cancelar devolvem o foco ao botão "Remover" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: `Remover ${SILVA.nomeClientePotencial}` });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Remover oportunidade' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    const dialog = await screen.findByRole('dialog', { name: 'Remover oportunidade' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('remover e confirmar: o foco não fica preso fora da página e o teclado segue funcionando', async () => {
    await abrir();
    const u = user();
    const dialog = await abrirRemocao(u, SILVA.nomeClientePotencial);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await semDialogo();
    expect(await screen.findByText('Oportunidade removida.')).toBeInTheDocument();
    expect(document.body.contains(document.activeElement)).toBe(true);
    await u.tab();
    expect(document.body.contains(document.activeElement)).toBe(true);
  });
});
