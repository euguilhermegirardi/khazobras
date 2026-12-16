import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { AREIA, CIMENTO, erro500, erroJson, estoqueApi, HISTORICO_CIMENTO, ITENS_TRES, ROTA } from '@/test/estoque';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir() {
  const api = estoqueApi(ITENS_TRES, { [CIMENTO.id]: HISTORICO_CIMENTO });
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirHistorico(u: ReturnType<typeof user>, nome = CIMENTO.nome) {
  await u.click(screen.getByRole('button', { name: `Histórico de ${nome}` }));
  return screen.findByRole('dialog', { name: `Histórico de ${nome}` });
}

describe('Estoque - histórico de movimentações', () => {
  it('lista na ordem do backend, com badge de texto, data dd/MM/yyyy, sinal e unidade', async () => {
    await abrir();
    const dialog = await abrirHistorico(user());

    const tabela = await within(dialog).findByRole('table');
    for (const coluna of ['Data', 'Tipo', 'Quantidade']) {
      expect(within(tabela).getByRole('columnheader', { name: coluna })).toBeInTheDocument();
    }
    const linhas = within(tabela).getAllByRole('row').slice(1);
    expect(linhas.map((l) => l.textContent)).toEqual([
      '10/12/2026Saída−30 saco',
      '05/12/2026Entrada+100,5 saco',
      '20/11/2026Saída−20 saco',
      '01/11/2026Entrada+69,5 saco',
    ]);
  });

  it('explica a correção por movimentação oposta e não oferece editar nem estornar', async () => {
    await abrir();
    const dialog = await abrirHistorico(user());
    await within(dialog).findByRole('table');

    expect(dialog).toHaveTextContent('para corrigir, registre a movimentação oposta');
    const botoes = within(dialog)
      .getAllByRole('button')
      .map((b) => b.textContent?.trim() ?? b.getAttribute('aria-label'));
    expect(botoes.filter((nome) => /editar|estorn|remover|excluir|apagar|desfazer/i.test(String(nome)))).toEqual([]);
    expect(within(dialog).getAllByRole('button', { name: 'Fechar' }).length).toBeGreaterThan(0);
  });

  it('carregando: mostra a espera; ao chegar, a tabela', async () => {
    await abrir();
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras/:obraId/estoque/itens/:id/movimentacoes`, async () => {
        await portao;
        return HttpResponse.json(HISTORICO_CIMENTO);
      }),
    );
    const dialog = await abrirHistorico(user());

    expect(await within(dialog).findByText('Carregando histórico…')).toBeInTheDocument();
    liberar();
    expect(await within(dialog).findByRole('table')).toBeInTheDocument();
  });

  it('vazio: item sem movimentações mostra a mensagem, sem tabela', async () => {
    await abrir();
    const dialog = await abrirHistorico(user(), AREIA.nome);

    expect(await within(dialog).findByText('Nenhuma movimentação registrada')).toBeInTheDocument();
    expect(within(dialog).queryByRole('table')).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Mostrando as 500/)).not.toBeInTheDocument();
  });

  it('erro 500: código do suporte e "Tentar novamente" recarrega', async () => {
    await abrir();
    let falhar = true;
    server.use(
      http.get(`${API}/obras/:obraId/estoque/itens/:id/movimentacoes`, () =>
        falhar ? erro500('req-estoque-hist') : HttpResponse.json(HISTORICO_CIMENTO),
      ),
    );
    const u = user();
    const dialog = await abrirHistorico(u);

    expect(await within(dialog).findByText('Código para o suporte: req-estoque-hist')).toBeInTheDocument();
    falhar = false;
    await u.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(dialog).findByRole('table')).toBeInTheDocument();
  });

  it('404 do item: só a mensagem, sem "Tentar novamente"', async () => {
    await abrir();
    server.use(http.get(`${API}/obras/:obraId/estoque/itens/:id/movimentacoes`, () => erroJson(404)));
    const dialog = await abrirHistorico(user());

    expect(
      await within(dialog).findByText('Item não encontrado: ele pode ter sido removido. Feche e confira a lista.'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('table')).not.toBeInTheDocument();
  });

  it('depois de registrar uma movimentação, o histórico mostra a nova no topo', async () => {
    await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: `Registrar movimentação de ${CIMENTO.nome}` }));
    const mov = await screen.findByRole('dialog', { name: 'Registrar movimentação' });
    await u.selectOptions(within(mov).getByLabelText('Tipo'), 'saida');
    fireEvent.change(within(mov).getByLabelText(/^Quantidade/), { target: { value: '5' } });
    await u.click(within(mov).getByRole('button', { name: 'Registrar' }));
    await screen.findByText('Saída registrada. Saldo: 115 saco');

    const dialog = await abrirHistorico(u);
    const tabela = await within(dialog).findByRole('table');
    await waitFor(() => expect(within(tabela).getAllByRole('row')).toHaveLength(6));
    expect(within(tabela).getAllByRole('row')[1]).toHaveTextContent(/Saída−5 saco$/);
  });

  it('o histórico de um item não mostra o de outro (consulta pelo id certo)', async () => {
    const api = await abrir();
    await abrirHistorico(user(), AREIA.nome);

    await waitFor(() =>
      expect(api.caminhos.some((c) => c.endsWith(`/estoque/itens/${AREIA.id}/movimentacoes`))).toBe(true),
    );
    expect(api.caminhos.some((c) => c.endsWith(`/estoque/itens/${CIMENTO.id}/movimentacoes`))).toBe(false);
  });
});
