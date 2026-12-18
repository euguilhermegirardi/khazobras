import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { ProximaAcao } from '@/interfaces/proximasAcoes';
import { renderApp } from '@/test/helpers';
import {
  ACOES_QUATRO,
  ATRASADA,
  CONCLUIDA,
  erro500,
  erroJson,
  FUTURA,
  proximasAcoesApi,
  ROTA,
  SEM_PRAZO,
} from '@/test/proximasAcoes';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();
const kpi = (rotulo: string) => screen.getByText(rotulo).nextElementSibling as HTMLElement;
const seletor = (descricao: string) => screen.getByLabelText(`Status de ${descricao}`);
const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

async function abrir(lista: ProximaAcao[] = ACOES_QUATRO) {
  const api = proximasAcoesApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

describe('Próximas ações - trocar o status na linha', () => {
  it('PUT com a ação inteira e o status novo em snake_case; avisa e o badge muda', async () => {
    const api = await abrir();

    await user().selectOptions(seletor(FUTURA.descricao), 'em_andamento');

    expect(await screen.findByText('Status atualizado.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        id: FUTURA.id,
        body: {
          descricao: FUTURA.descricao,
          responsavel: 'Equipe de estrutura',
          prazo: '2027-01-15',
          status: 'em_andamento',
        },
      },
    ]);
    await waitFor(() => {
      const linha = within(screen.getByRole('table')).getByTitle(FUTURA.descricao).closest('tr') as HTMLElement;
      expect(within(linha).getAllByRole('cell')[3]).toHaveTextContent(/^Em andamento$/);
    });
  });

  it('ação sem responsável e sem prazo mantém os dois como null no PUT (não vira string vazia nem some)', async () => {
    const api = await abrir();

    await user().selectOptions(seletor(SEM_PRAZO.descricao), 'concluida');

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({
      descricao: SEM_PRAZO.descricao,
      responsavel: null,
      prazo: null,
      status: 'concluida',
    });
  });

  it('concluir uma ação atrasada tira o "Atrasada" e atualiza os KPIs (atrasadas 0, concluídas 2, em aberto 2)', async () => {
    await abrir();
    await waitFor(() => expect(kpi('Atrasadas')).toHaveTextContent(/^1$/));

    await user().selectOptions(seletor(ATRASADA.descricao), 'concluida');

    await waitFor(() => expect(kpi('Atrasadas')).toHaveTextContent(/^0$/));
    expect(kpi('Concluídas')).toHaveTextContent(/^2$/);
    expect(kpi('Em aberto')).toHaveTextContent(/^2$/);
    expect(kpi('Total de ações')).toHaveTextContent(/^4$/);
    const linha = within(screen.getByRole('table')).getByTitle(ATRASADA.descricao).closest('tr') as HTMLElement;
    expect(within(linha).getAllByRole('cell')[3]).toHaveTextContent(/^Concluída$/);
  });

  it('reabrir uma ação concluída (de volta a pendente) também é um PUT completo', async () => {
    const api = await abrir();

    await user().selectOptions(seletor(CONCLUIDA.descricao), 'pendente');

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body.status).toBe('pendente');
    expect(api.puts[0]?.body.descricao).toBe(CONCLUIDA.descricao);
  });

  it('enquanto a troca está em andamento os seletores ficam travados; depois voltam', async () => {
    await abrir();
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.put(`${API}/obras/:obraId/proximas-acoes/:id`, async () => {
        await portao;
        return HttpResponse.json({ ...FUTURA, status: 'EmAndamento' });
      }),
    );

    await user().selectOptions(seletor(FUTURA.descricao), 'em_andamento');

    await waitFor(() => expect(seletor(ATRASADA.descricao)).toBeDisabled());
    expect(seletor(FUTURA.descricao)).toBeDisabled();
    liberar();
    expect(await screen.findByText('Status atualizado.')).toBeInTheDocument();
    await waitFor(() => expect(seletor(ATRASADA.descricao)).toBeEnabled());
  });

  it('500: código do suporte na página, o seletor volta ao status do servidor e nada de "Status atualizado."', async () => {
    await abrir();
    server.use(http.put(`${API}/obras/:obraId/proximas-acoes/:id`, () => erro500('req-acoes-status')));

    await user().selectOptions(seletor(FUTURA.descricao), 'concluida');

    expect(await screen.findByText('Código para o suporte: req-acoes-status')).toBeInTheDocument();
    expect(screen.queryByText('Status atualizado.')).not.toBeInTheDocument();
    await waitFor(() => expect(seletor(FUTURA.descricao)).toHaveValue('pendente'));
    const linha = within(screen.getByRole('table')).getByTitle(FUTURA.descricao).closest('tr') as HTMLElement;
    expect(within(linha).getAllByRole('cell')[3]).toHaveTextContent(/^Pendente$/);
  });

  it('409: a mensagem da API aparece na página', async () => {
    await abrir();
    server.use(
      http.put(`${API}/obras/:obraId/proximas-acoes/:id`, () => erroJson(409, { message: 'Ação em conflito.' })),
    );

    await user().selectOptions(seletor(FUTURA.descricao), 'concluida');

    expect(await screen.findByText('Ação em conflito.')).toBeInTheDocument();
    expect(screen.queryByText('Status atualizado.')).not.toBeInTheDocument();
  });

  it('403: aviso de permissão e o status não muda', async () => {
    await abrir();
    server.use(http.put(`${API}/obras/:obraId/proximas-acoes/:id`, () => erroJson(403)));

    await user().selectOptions(seletor(FUTURA.descricao), 'concluida');

    expect(await screen.findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    await waitFor(() => expect(seletor(FUTURA.descricao)).toHaveValue('pendente'));
  });

  it('404 (removida por outra pessoa): aviso e a lista é recarregada sem a ação', async () => {
    const api = await abrir();
    const antes = api.gets;
    api.definir([ATRASADA, CONCLUIDA, SEM_PRAZO]);

    await user().selectOptions(seletor(FUTURA.descricao), 'concluida');

    expect(
      await screen.findByText('Ação não encontrada: ela pode ter sido removida. A lista foi atualizada.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() => expect(screen.queryByLabelText(`Status de ${FUTURA.descricao}`)).not.toBeInTheDocument());
  });

  it('o aviso de sucesso some ao abrir outro diálogo (não fica velho na tela)', async () => {
    await abrir();
    const u = user();

    await u.selectOptions(seletor(FUTURA.descricao), 'em_andamento');
    expect(await screen.findByText('Status atualizado.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Adicionar ação' }));
    await screen.findByRole('dialog', { name: 'Adicionar ação' });

    expect(screen.queryByText('Status atualizado.')).not.toBeInTheDocument();
  });
});

describe('Próximas ações - excluir', () => {
  const abrirExclusao = async (u: ReturnType<typeof user>, descricao: string) => {
    await u.click(screen.getByRole('button', { name: `Excluir ${descricao}` }));
    return screen.findByRole('dialog', { name: 'Excluir ação' });
  };

  it('abrir a confirmação não chama o DELETE; o texto cita a ação e diz que é definitivo', async () => {
    const api = await abrir();
    const dialog = await abrirExclusao(user(), SEM_PRAZO.descricao);

    expect(dialog).toHaveTextContent(`Excluir a ação “${SEM_PRAZO.descricao}”?`);
    expect(dialog).toHaveTextContent('definitiva');
    expect(api.deletes).toHaveLength(0);
  });

  it('cancelar fecha sem DELETE e a lista segue igual', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirExclusao(u, SEM_PRAZO.descricao);

    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await semDialogo();
    expect(api.deletes).toHaveLength(0);
    expect(screen.getByText(SEM_PRAZO.descricao)).toBeInTheDocument();
  });

  it('confirmar: DELETE do id certo (204), avisa, a linha some e os KPIs caem', async () => {
    const api = await abrir();
    const u = user();
    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^4$/));
    const dialog = await abrirExclusao(u, SEM_PRAZO.descricao);

    await u.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    await semDialogo();
    expect(await screen.findByText('Ação excluída.')).toBeInTheDocument();
    expect(api.deletes).toEqual([SEM_PRAZO.id]);
    await waitFor(() => expect(screen.queryByText(SEM_PRAZO.descricao)).not.toBeInTheDocument());
    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^3$/));
    expect(kpi('Em aberto')).toHaveTextContent(/^2$/);
  });

  it('excluir a última ação leva ao estado vazio com o botão de adicionar', async () => {
    const api = proximasAcoesApi([FUTURA]);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();
    const dialog = await abrirExclusao(u, FUTURA.descricao);

    await u.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    expect(await screen.findByText('Nenhuma ação cadastrada para esta obra')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Adicionar ação' }).length).toBeGreaterThan(0);
  });

  it('o botão mostra "Excluindo…" e trava enquanto o DELETE está em andamento', async () => {
    await abrir();
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.delete(`${API}/obras/:obraId/proximas-acoes/:id`, async () => {
        await portao;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const u = user();
    const dialog = await abrirExclusao(u, SEM_PRAZO.descricao);

    await u.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    expect(await within(dialog).findByRole('button', { name: 'Excluindo…' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    liberar();
    await semDialogo();
  });

  it('404 (já removida por outra pessoa): mensagem no diálogo, que fica aberto, e a lista é recarregada', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirExclusao(u, FUTURA.descricao);
    const antes = api.gets;
    api.definir([ATRASADA, CONCLUIDA, SEM_PRAZO]);

    await u.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    expect(
      await within(dialog).findByText('Ação não encontrada: ela já pode ter sido removida. Feche e confira a lista.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Excluir ação' })).toBeInTheDocument();
    expect(screen.queryByText('Ação excluída.')).not.toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() => expect(screen.queryByRole('button', { name: `Editar ${FUTURA.descricao}` })).toBeNull());
  });

  it('500: código do suporte no diálogo; a ação continua na lista; dá para tentar de novo', async () => {
    await abrir();
    let falhar = true;
    server.use(
      http.delete(`${API}/obras/:obraId/proximas-acoes/:id`, () =>
        falhar ? erro500('req-acoes-del') : new HttpResponse(null, { status: 204 }),
      ),
    );
    const u = user();
    const dialog = await abrirExclusao(u, SEM_PRAZO.descricao);

    await u.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    expect(await within(dialog).findByText('Código para o suporte: req-acoes-del')).toBeInTheDocument();
    expect(screen.getByText(SEM_PRAZO.descricao)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Excluir' })).toBeEnabled();

    falhar = false;
    await u.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText('Ação excluída.')).toBeInTheDocument();
  });

  it('403: aviso de permissão no diálogo e a ação permanece', async () => {
    await abrir();
    server.use(http.delete(`${API}/obras/:obraId/proximas-acoes/:id`, () => erroJson(403)));
    const u = user();
    const dialog = await abrirExclusao(u, SEM_PRAZO.descricao);

    await u.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    expect(await within(dialog).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    expect(screen.getByText(SEM_PRAZO.descricao)).toBeInTheDocument();
  });

  it('foco: Esc e Cancelar devolvem o foco ao "Excluir" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: `Excluir ${SEM_PRAZO.descricao}` });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Excluir ação' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    const dialog = await screen.findByRole('dialog', { name: 'Excluir ação' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('excluir e confirmar: o foco não fica preso fora da página e o teclado segue funcionando', async () => {
    await abrir();
    const u = user();
    const dialog = await abrirExclusao(u, SEM_PRAZO.descricao);

    await u.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    await semDialogo();
    expect(await screen.findByText('Ação excluída.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: `Excluir ${SEM_PRAZO.descricao}` })).toBeNull());
    expect(document.body.contains(document.activeElement)).toBe(true);
    await u.tab();
    expect(document.body.contains(document.activeElement)).toBe(true);
  });
});
