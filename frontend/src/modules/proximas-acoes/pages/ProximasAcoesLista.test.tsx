import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { ProximaAcao } from '@/interfaces/proximasAcoes';
import { renderApp } from '@/test/helpers';
import {
  ACOES_QUATRO,
  acao,
  ATRASADA,
  CONCLUIDA,
  erro500,
  erroJson,
  FUTURA,
  ID_ACAO_5,
  OBRA_ID,
  proximasAcoesApi,
  ROTA,
  SEM_PRAZO,
} from '@/test/proximasAcoes';
import { API, server } from '@/test/server';

const linha = (descricao: string) =>
  within(screen.getByRole('table')).getByTitle(descricao).closest('tr') as HTMLElement;
const celulas = (descricao: string) => within(linha(descricao)).getAllByRole('cell');
const kpi = (rotulo: string) => screen.getByText(rotulo).nextElementSibling as HTMLElement;

async function abrir(lista: ProximaAcao[] = ACOES_QUATRO) {
  const api = proximasAcoesApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  if (lista.length > 0) await screen.findByRole('table');
  else await screen.findByText('Nenhuma ação cadastrada para esta obra');
  return api;
}

describe('Próximas ações - quatro estados', () => {
  it('carregando: mostra a espera, esconde "Adicionar ação" e os KPIs ficam com "—"; ao chegar mostra a tabela', async () => {
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras/:obraId/proximas-acoes`, async () => {
        await portao;
        return HttpResponse.json(ACOES_QUATRO);
      }),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Carregando ações…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar ação' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    for (const rotulo of ['Total de ações', 'Em aberto', 'Atrasadas', 'Concluídas']) {
      expect(kpi(rotulo)).toHaveTextContent('—');
    }
    liberar();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar ação' })).toBeInTheDocument();
  });

  it('vazia: instrução e botão de adicionar, sem tabela, sem erro, sem "Limpar filtros" e KPIs em 0', async () => {
    await abrir([]);

    expect(screen.getByText(/Registre a primeira ação/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Adicionar ação' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^0$/));
    expect(kpi('Em aberto')).toHaveTextContent(/^0$/);
    expect(kpi('Atrasadas')).toHaveTextContent(/^0$/);
    expect(kpi('Concluídas')).toHaveTextContent(/^0$/);
  });

  it('vazia: o botão do estado vazio abre o diálogo de nova ação', async () => {
    await abrir([]);
    const botoes = screen.getAllByRole('button', { name: 'Adicionar ação' });
    await userEvent.setup().click(botoes[botoes.length - 1] as HTMLElement);

    expect(await screen.findByRole('dialog', { name: 'Adicionar ação' })).toBeInTheDocument();
  });

  it('erro 500: código do suporte, sem "Adicionar ação", KPIs em "—"; "Tentar novamente" recarrega', async () => {
    let falhar = true;
    server.use(
      http.get(`${API}/obras/:obraId/proximas-acoes`, () =>
        falhar ? erro500('req-acoes-1') : HttpResponse.json(ACOES_QUATRO),
      ),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Código para o suporte: req-acoes-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar ação' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(kpi('Total de ações')).toHaveTextContent('—');

    falhar = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar ação' })).toBeInTheDocument();
    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^4$/));
  });

  it.each([
    [403, 'Você não tem permissão para esta ação.'],
    [404, 'Não encontrado.'],
  ])('%s na lista: aviso com "Tentar novamente", sem tabela e sem ações de escrita', async (status, mensagem) => {
    server.use(http.get(`${API}/obras/:obraId/proximas-acoes`, () => erroJson(status)));
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText(mensagem)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar ação' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('a obra da rota vai em toda chamada e o GET inicial é um só (lista e KPIs compartilham a consulta)', async () => {
    const api = await abrir();
    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^4$/));

    expect(api.consultas).toEqual(['']);
    expect(api.obras.length).toBeGreaterThan(0);
    expect(api.obras.every((id) => id === OBRA_ID)).toBe(true);
  });
});

describe('Próximas ações - tabela', () => {
  it('colunas do SPEC: ação, responsável, prazo, status, alterar status e ações', async () => {
    await abrir();
    const tabela = screen.getByRole('table');

    for (const coluna of ['Ação', 'Responsável', 'Prazo', 'Status', 'Alterar status', 'Ações']) {
      expect(within(tabela).getByRole('columnheader', { name: coluna })).toBeInTheDocument();
    }
  });

  it('a lista chega na ordem do servidor e uma linha por ação', async () => {
    await abrir();

    const descricoes = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0]?.textContent);
    expect(descricoes).toEqual(ACOES_QUATRO.map((a) => a.descricao));
  });

  it('prazo em dd/MM/yyyy (sem voltar um dia pelo fuso) e "Sem prazo" quando é null', async () => {
    await abrir();

    expect(celulas(ATRASADA.descricao)[2]).toHaveTextContent(/^10\/12\/2026$/);
    expect(celulas(CONCLUIDA.descricao)[2]).toHaveTextContent(/^05\/12\/2026$/);
    expect(celulas(FUTURA.descricao)[2]).toHaveTextContent(/^15\/01\/2027$/);
    expect(celulas(SEM_PRAZO.descricao)[2]).toHaveTextContent(/^Sem prazo$/);
  });

  it('responsável null aparece como "—" e os preenchidos aparecem como estão', async () => {
    await abrir();

    expect(celulas(SEM_PRAZO.descricao)[1]).toHaveTextContent(/^—$/);
    expect(celulas(ATRASADA.descricao)[1]).toHaveTextContent(/^Fornecedor Silva$/);
  });

  it('badge: "Atrasada" tem prioridade sobre Pendente e Em andamento; os demais mostram o status', async () => {
    const pendenteAtrasada = acao({
      id: ID_ACAO_5,
      descricao: 'Pagar o frete',
      status: 'Pendente',
      atrasada: true,
      prazo: '2026-12-01',
    });
    await abrir([...ACOES_QUATRO, pendenteAtrasada]);

    // Em andamento + atrasada
    expect(celulas(ATRASADA.descricao)[3]).toHaveTextContent(/^Atrasada$/);
    // Pendente + atrasada
    expect(celulas(pendenteAtrasada.descricao)[3]).toHaveTextContent(/^Atrasada$/);
    // Sem atraso: o status por extenso
    expect(celulas(CONCLUIDA.descricao)[3]).toHaveTextContent(/^Concluída$/);
    expect(celulas(SEM_PRAZO.descricao)[3]).toHaveTextContent(/^Pendente$/);
    expect(celulas(FUTURA.descricao)[3]).toHaveTextContent(/^Pendente$/);
  });

  it('em andamento sem atraso mostra "Em andamento"', async () => {
    const andando = acao({ descricao: 'Montar a fôrma', status: 'EmAndamento', atrasada: false, prazo: '2027-03-01' });
    await abrir([andando]);

    expect(celulas(andando.descricao)[3]).toHaveTextContent(/^Em andamento$/);
  });

  it('o seletor da linha reflete o status atual (snake_case) mesmo quando o badge diz "Atrasada"', async () => {
    await abrir();

    expect(screen.getByLabelText(`Status de ${ATRASADA.descricao}`)).toHaveValue('em_andamento');
    expect(screen.getByLabelText(`Status de ${CONCLUIDA.descricao}`)).toHaveValue('concluida');
    expect(screen.getByLabelText(`Status de ${SEM_PRAZO.descricao}`)).toHaveValue('pendente');
  });

  it('cada linha tem Editar e Excluir com o nome da ação', async () => {
    await abrir();

    for (const a of ACOES_QUATRO) {
      expect(screen.getByRole('button', { name: `Editar ${a.descricao}` })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Excluir ${a.descricao}` })).toBeInTheDocument();
    }
  });

  it('a descrição e o responsável longos ficam inteiros no title e a célula trunca', async () => {
    const longa =
      'Definir o acabamento do banheiro social junto com a arquiteta e comparar as três opções de revestimento';
    const responsavel = 'Arquiteta Marina Albuquerque de Souza e equipe de compras do escritório central';
    await abrir([acao({ descricao: longa, responsavel })]);

    expect(screen.getByTitle(longa).className).toContain('truncate');
    expect(screen.getByTitle(responsavel).className).toContain('truncate');
  });
});

describe('Próximas ações - KPIs', () => {
  it('total, em aberto (pendentes e em andamento), atrasadas (campo da API) e concluídas', async () => {
    await abrir();

    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^4$/));
    expect(kpi('Em aberto')).toHaveTextContent(/^3$/);
    expect(kpi('Atrasadas')).toHaveTextContent(/^1$/);
    expect(kpi('Concluídas')).toHaveTextContent(/^1$/);
  });

  it('"atrasadas" segue o campo `atrasada` da API, não a data (prazo vencido com atrasada=false não conta)', async () => {
    await abrir([acao({ prazo: '2020-01-01', status: 'Pendente', atrasada: false })]);

    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^1$/));
    expect(kpi('Atrasadas')).toHaveTextContent(/^0$/);
    expect(kpi('Em aberto')).toHaveTextContent(/^1$/);
  });

  it('não mudam ao filtrar (contam a lista inteira da obra), nem com filtro sem resultado', async () => {
    const api = await abrir();
    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^4$/));
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Status'), 'concluida');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?status=concluida'));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(kpi('Total de ações')).toHaveTextContent(/^4$/);
    expect(kpi('Em aberto')).toHaveTextContent(/^3$/);

    await u.type(screen.getByLabelText('Buscar'), 'zzzz');
    expect(await screen.findByText('Nenhuma ação com esses filtros')).toBeInTheDocument();
    expect(kpi('Total de ações')).toHaveTextContent(/^4$/);
    expect(kpi('Concluídas')).toHaveTextContent(/^1$/);
  });
});

describe('Próximas ações - filtros', () => {
  it('status vai em snake_case na query; "Todos os status" tira o parâmetro; nunca `status=` vazio', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Status'), 'em_andamento');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?status=em_andamento'));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(within(screen.getByRole('table')).getByText(ATRASADA.descricao)).toBeInTheDocument();

    await u.selectOptions(screen.getByLabelText('Status'), 'todos');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
    expect(api.consultas.some((q) => /status=(&|$)/.test(q))).toBe(false);
    expect(api.consultas.some((q) => /status=(Pendente|EmAndamento|Concluida)/.test(q))).toBe(false);
  });

  it('cada status do filtro usa o valor do request (pendente, em_andamento, concluida)', async () => {
    const api = await abrir();
    const u = userEvent.setup();
    const select = screen.getByLabelText('Status');

    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => (o as HTMLOptionElement).value),
    ).toEqual(['todos', 'pendente', 'em_andamento', 'concluida']);
    await u.selectOptions(select, 'pendente');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?status=pendente'));
    await u.selectOptions(select, 'concluida');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?status=concluida'));
  });

  it('busca com atraso: digitar rápido manda uma só consulta com o texto final aparado; nunca `?busca=` vazio', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), '  cimento ');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?busca=cimento'));
    expect(api.consultas.filter((q) => q !== '')).toEqual(['?busca=cimento']);

    await u.clear(screen.getByLabelText('Buscar'));
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
    expect(api.consultas.some((q) => /busca=(&|$)/.test(q))).toBe(false);
  });

  it('a busca espera 300 ms: logo após digitar ainda não consultou', async () => {
    const api = await abrir();
    const antes = api.gets;

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'cimento' } });
    expect(api.gets).toBe(antes);
    expect(screen.getByLabelText('Buscar')).toHaveValue('cimento');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?busca=cimento'));
  });

  it('busca e status juntos vão na mesma consulta', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Status'), 'pendente');
    await u.type(screen.getByLabelText('Buscar'), 'hidráulico');

    await waitFor(() =>
      expect(api.consultas[api.consultas.length - 1]).toBe(
        `?busca=${encodeURIComponent('hidráulico')}&status=pendente`,
      ),
    );
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(within(screen.getByRole('table')).getByText(SEM_PRAZO.descricao)).toBeInTheDocument();
  });

  it('busca por responsável (o servidor procura em descrição e responsável)', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'silva');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?busca=silva'));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(within(screen.getByRole('table')).getByText(ATRASADA.descricao)).toBeInTheDocument();
  });

  it('o campo de busca limita a 150 caracteres', async () => {
    await abrir();
    const campo = screen.getByLabelText('Buscar');

    expect(campo).toHaveAttribute('maxlength', '150');
    await userEvent.setup().type(campo, 'a'.repeat(160));
    expect((campo as HTMLInputElement).value).toHaveLength(150);
  });

  it('vazia por filtro: mensagem própria (não a de obra vazia) e "Limpar filtros" restaura busca, status e lista', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Status'), 'concluida');
    await u.type(screen.getByLabelText('Buscar'), 'zzzz');
    expect(await screen.findByText('Nenhuma ação com esses filtros')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma ação cadastrada para esta obra')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Buscar')).toHaveValue('zzzz');

    await u.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(screen.getByLabelText('Buscar')).toHaveValue('');
    expect(screen.getByLabelText('Status')).toHaveValue('todos');
    expect(await screen.findByRole('table')).toBeInTheDocument();
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
  });

  it('com filtro ativo e sem resultado o botão "Adicionar ação" do cabeçalho segue disponível', async () => {
    await abrir();
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Status'), 'concluida');
    await u.type(screen.getByLabelText('Buscar'), 'zzzz');
    await screen.findByText('Nenhuma ação com esses filtros');

    expect(screen.getByRole('button', { name: 'Adicionar ação' })).toBeInTheDocument();
  });

  it('erro 400 do status inválido vira o estado de erro com "Tentar novamente"', async () => {
    await abrir();
    server.use(
      http.get(`${API}/obras/:obraId/proximas-acoes`, () =>
        erroJson(400, { status: 400, errors: { status: ['O status deve ser pendente, em_andamento ou concluida.'] } }),
      ),
    );

    await userEvent.setup().selectOptions(screen.getByLabelText('Status'), 'pendente');

    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});
