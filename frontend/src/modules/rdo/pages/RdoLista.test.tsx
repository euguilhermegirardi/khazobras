import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { erro500, rdo, rdoApi, rdoId, RDOS_TRES, ROTA } from '@/test/rdo';
import { API, server } from '@/test/server';

const linhas = () => Array.from(screen.getByRole('table').querySelectorAll('tbody tr'));
const periodo = (rotulo: 'De' | 'Até', valor: string) =>
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

describe('RDO - lista', () => {
  it('mostra os RDOs da data mais nova para a mais antiga, com data, dia da semana, clima, condição, pessoas e resumo', async () => {
    // A API entrega a ordem; o fixture embaralha de propósito para provar que o servidor decide.
    server.use(...rdoApi([RDOS_TRES[2]!, RDOS_TRES[0]!, RDOS_TRES[1]!]).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table');
    const [sexta, quinta, quarta] = linhas();
    expect(linhas()).toHaveLength(3);

    expect(sexta).toHaveTextContent('18/12/2026');
    expect(sexta).toHaveTextContent('sex');
    expect(sexta).toHaveTextContent('Manhã: Sol');
    expect(sexta).toHaveTextContent('Tarde: Chuva forte');
    expect(within(sexta as HTMLElement).getByText('Parcial')).toBeInTheDocument();
    expect(sexta).toHaveTextContent('Concretagem da laje do 2º pavimento.');
    expect(within(sexta as HTMLElement).getByText('6')).toBeInTheDocument();

    expect(quinta).toHaveTextContent('17/12/2026');
    expect(quinta).toHaveTextContent('qui');
    expect(quinta).toHaveTextContent('Manhã: Nublado');
    expect(within(quinta as HTMLElement).getByText('Normal')).toBeInTheDocument();

    expect(quarta).toHaveTextContent('16/12/2026');
    expect(within(quarta as HTMLElement).getByText('Paralisado')).toBeInTheDocument();
    expect(tabela).toBeInTheDocument();
    expect(screen.getByText('3 RDOs')).toBeInTheDocument();
  });

  it('o clima "Chuva forte" dos dois turnos aparece com texto, sem truncate no elemento que o contém', async () => {
    server.use(...rdoApi([rdo({ climaManha: 'ChuvaForte', climaTarde: 'ChuvaForte' })]).handlers);
    renderApp(ROTA, 'Admin');

    await screen.findByRole('table');
    const textos = screen.getAllByText('Chuva forte');
    expect(textos).toHaveLength(2);
    for (const texto of textos) {
      // Nenhum ancestral até a célula pode truncar (o truncate trocaria o rótulo inteiro por reticências).
      for (let el: HTMLElement | null = texto; el && el.tagName !== 'TD'; el = el.parentElement) {
        expect(el).not.toHaveClass('truncate');
      }
    }
    const [linha] = linhas();
    expect(linha).toHaveTextContent('Manhã: Chuva forte');
    expect(linha).toHaveTextContent('Tarde: Chuva forte');
  });

  it('o indicador "Com ocorrências" aparece só nos RDOs que têm ocorrências', async () => {
    server.use(...rdoApi(RDOS_TRES).handlers);
    renderApp(ROTA, 'Admin');

    await screen.findByRole('table');
    const [sexta, quinta, quarta] = linhas() as HTMLElement[];
    expect(within(sexta!).getByText('Com ocorrências')).toBeInTheDocument();
    expect(within(quinta!).queryByText('Com ocorrências')).not.toBeInTheDocument();
    expect(within(quarta!).getByText('Com ocorrências')).toBeInTheDocument();
  });

  it('a primeira consulta vai com a obra da rota, página 0, 20 por página e sem parâmetros vazios', async () => {
    const api = rdoApi(RDOS_TRES);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    await screen.findByRole('table');
    expect(api.consultas).toEqual(['?pageIndex=0&pageSize=20']);
    expect(api.obras[0]).toBe('44444444-4444-4444-4444-444444444444');
  });

  it('mostra o carregamento enquanto a lista não chega', async () => {
    let liberar = () => {};
    const gate = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras/:obraId/rdo`, async () => {
        await gate;
        return HttpResponse.json({ totalItems: 0, pageIndex: 0, pageSize: 20, items: [] });
      }),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Carregando RDOs…')).toBeInTheDocument();
    liberar();
    expect(await screen.findByText('Nenhum RDO registrado')).toBeInTheDocument();
  });

  it('sem RDOs: mensagem vazia com a dica para o botão "Novo RDO" e sem tabela', async () => {
    server.use(...rdoApi([]).handlers);
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Nenhum RDO registrado')).toBeInTheDocument();
    expect(screen.getByText(/Use “Novo RDO”/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Novo RDO' })).toHaveLength(1);
  });

  it('erro 500: mostra a mensagem com o código de suporte e "Tentar novamente" recarrega a lista', async () => {
    let falhar = true;
    const api = rdoApi(RDOS_TRES);
    // Em um mesmo `use`, o primeiro handler da lista vence: o que falha vem antes dos da API em memória.
    server.use(
      http.get(`${API}/obras/:obraId/rdo`, () => (falhar ? erro500() : HttpResponse.json(emptyPage()))),
      ...api.handlers,
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Erro interno. Informe o código ao suporte.')).toBeInTheDocument();
    expect(screen.getByText('Código para o suporte: req-rdo-500')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    falhar = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Nenhum RDO registrado')).toBeInTheDocument();
  });

  it('obra inexistente (404): avisa e oferece voltar às obras', async () => {
    server.use(http.get(`${API}/obras/:obraId/rdo`, () => HttpResponse.json({}, { status: 404 })));
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText(/Obra não encontrada ou sem acesso/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar às obras' })).toHaveAttribute('href', '/admin');
  });
});

const emptyPage = () => ({ totalItems: 0, pageIndex: 0, pageSize: 20, items: [] });

describe('RDO - paginação', () => {
  const dia = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
  const vinteECinco = Array.from({ length: 25 }, (_, i) =>
    rdo({ id: rdoId(100 + i), data: dia(i), servicosExecutados: `Serviço do dia ${i}` }),
  );

  it('20 por página: "Página 1 de 2" e a segunda página traz os 5 mais antigos', async () => {
    const api = rdoApi(vinteECinco);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    await screen.findByRole('table');
    expect(linhas()).toHaveLength(20);
    expect(linhas()[0]).toHaveTextContent('Serviço do dia 24');
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
    expect(screen.getByText('25 RDOs')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Próxima' }));

    await waitFor(() => expect(screen.getByText('Página 2 de 2')).toBeInTheDocument());
    await waitFor(() => expect(linhas()).toHaveLength(5));
    expect(linhas()[4]).toHaveTextContent('Serviço do dia 0');
    expect(api.consultas).toContain('?pageIndex=1&pageSize=20');
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled();
  });

  it('mudar o período volta para a primeira página', async () => {
    const api = rdoApi(vinteECinco);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    await screen.findByRole('table');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Próxima' }));
    await waitFor(() => expect(screen.getByText('Página 2 de 2')).toBeInTheDocument());

    periodo('De', dia(0));
    await waitFor(() => expect(api.consultas.at(-1)).toBe(`?pageIndex=0&pageSize=20&dataInicio=${dia(0)}`));
    await waitFor(() => expect(screen.getByText('Página 1 de 2')).toBeInTheDocument());
  });
});

describe('RDO - filtro de período', () => {
  it('De e Até vão na consulta (inclusivos) e "Limpar" volta à lista toda', async () => {
    const api = rdoApi(RDOS_TRES);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'Limpar' })).not.toBeInTheDocument();

    periodo('De', '2026-12-17');
    periodo('Até', '2026-12-17');

    await waitFor(() => expect(linhas()).toHaveLength(1));
    expect(linhas()[0]).toHaveTextContent('17/12/2026');
    expect(api.consultas.at(-1)).toBe('?pageIndex=0&pageSize=20&dataInicio=2026-12-17&dataFim=2026-12-17');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Limpar' }));
    await waitFor(() => expect(linhas()).toHaveLength(3));
    expect(api.consultas.at(-1)).toBe('?pageIndex=0&pageSize=20');
    expect(screen.getByLabelText('De')).toHaveValue('');
    expect(screen.getByLabelText('Até')).toHaveValue('');
  });

  it('período sem RDOs: "Nenhum RDO neste período"', async () => {
    server.use(...rdoApi(RDOS_TRES).handlers);
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');

    periodo('De', '2026-01-01');
    periodo('Até', '2026-01-31');

    expect(await screen.findByText('Nenhum RDO neste período')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum RDO registrado')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('data final antes da inicial: mostra o erro no campo e não consulta a API com esse período', async () => {
    const api = rdoApi(RDOS_TRES);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const antes = api.consultas.length;

    periodo('De', '2026-12-17');
    await waitFor(() => expect(api.consultas.length).toBe(antes + 1));
    periodo('Até', '2026-12-10');

    expect(await screen.findByText('A data final não pode ser anterior à inicial.')).toBeInTheDocument();
    expect(screen.getByLabelText('Até')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Corrija o período para ver os RDOs.')).toBeInTheDocument();
    expect(api.consultas.length).toBe(antes + 1);
  });

  it('400 do servidor no período aparece num alerta, sem derrubar a tela', async () => {
    server.use(
      http.get(`${API}/obras/:obraId/rdo`, () =>
        HttpResponse.json(
          { errors: { dataFim: ['dataFim inválida.'] }, message: 'Período inválido.' },
          { status: 400 },
        ),
      ),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Período inválido.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });
});
