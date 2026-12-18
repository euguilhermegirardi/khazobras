import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { ProximaAcao, ProximaAcaoRequest } from '@/interfaces/proximasAcoes';
import { renderApp } from '@/test/helpers';
import {
  ACOES_QUATRO,
  ATRASADA,
  erro500,
  erroJson,
  FUTURA,
  OBRA_ID,
  proximasAcoesApi,
  ROTA,
  SEM_PRAZO,
} from '@/test/proximasAcoes';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir(lista: ProximaAcao[] = ACOES_QUATRO) {
  const api = proximasAcoesApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirNova(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: 'Adicionar ação' }));
  return screen.findByRole('dialog', { name: 'Adicionar ação' });
}

async function abrirEdicao(u: ReturnType<typeof user>, descricao: string) {
  await u.click(screen.getByRole('button', { name: `Editar ${descricao}` }));
  return screen.findByRole('dialog', { name: 'Editar ação' });
}

const preencher = (dialog: HTMLElement, rotulo: string, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

const enviarNova = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Adicionar ação' }));

const salvar = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('Próximas ações - adicionar', () => {
  it('o diálogo abre vazio, com status "Pendente" e as três opções de status', async () => {
    await abrir();
    const dialog = await abrirNova(user());

    expect(within(dialog).getByLabelText('Descrição')).toHaveValue('');
    expect(within(dialog).getByLabelText('Responsável')).toHaveValue('');
    expect(within(dialog).getByLabelText('Prazo')).toHaveValue('');
    expect(within(dialog).getByLabelText('Status')).toHaveValue('pendente');
    expect(
      within(within(dialog).getByLabelText('Status'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Pendente', 'Em andamento', 'Concluída']);
  });

  it('só com a descrição: POST com texto aparado, responsável e prazo null e status pendente; fecha, avisa e lista', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    await u.type(within(dialog).getByLabelText('Descrição'), '  Comprar tijolos ');
    await enviarNova(u, dialog);

    await semDialogo();
    expect(await screen.findByText('Ação adicionada.')).toBeInTheDocument();
    expect(api.posts).toEqual([{ descricao: 'Comprar tijolos', responsavel: null, prazo: null, status: 'pendente' }]);
    expect(api.obras.every((id) => id === OBRA_ID)).toBe(true);
    expect(await within(screen.getByRole('table')).findByTitle('Comprar tijolos')).toBeInTheDocument();
  });

  it('com todos os campos: responsável aparado, prazo yyyy-MM-dd e status em snake_case', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Descrição', 'Comprar tijolos');
    preencher(dialog, 'Responsável', '  Depósito Central ');
    preencher(dialog, 'Prazo', '2026-12-30');
    await u.selectOptions(within(dialog).getByLabelText('Status'), 'em_andamento');
    await enviarNova(u, dialog);

    await semDialogo();
    expect(api.posts).toEqual([
      { descricao: 'Comprar tijolos', responsavel: 'Depósito Central', prazo: '2026-12-30', status: 'em_andamento' },
    ]);
    const linha = (await within(screen.getByRole('table')).findByTitle('Comprar tijolos')).closest('tr') as HTMLElement;
    expect(within(linha).getAllByRole('cell')[2]).toHaveTextContent('30/12/2026');
    expect(within(linha).getAllByRole('cell')[3]).toHaveTextContent('Em andamento');
  });

  it('responsável só com espaços vira null; o prazo no passado é aceito', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Descrição', 'Registrar algo já vencido');
    preencher(dialog, 'Responsável', '    ');
    preencher(dialog, 'Prazo', '2020-01-15');
    await enviarNova(u, dialog);

    await semDialogo();
    expect(api.posts).toEqual([
      { descricao: 'Registrar algo já vencido', responsavel: null, prazo: '2020-01-15', status: 'pendente' },
    ]);
  });

  it('o corpo do POST só leva os quatro campos do contrato (sem obraId, id nem atrasada)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Descrição', 'Algo');
    await enviarNova(u, dialog);

    await semDialogo();
    expect(Object.keys(api.posts[0] ?? {}).sort()).toEqual(['descricao', 'prazo', 'responsavel', 'status']);
  });

  it('o novo item aparece nos KPIs (total e em aberto sobem)', async () => {
    await abrir();
    const u = user();
    const kpi = (r: string) => screen.getByText(r).nextElementSibling as HTMLElement;
    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^4$/));

    const dialog = await abrirNova(u);
    preencher(dialog, 'Descrição', 'Algo');
    await enviarNova(u, dialog);

    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^5$/));
    expect(kpi('Em aberto')).toHaveTextContent(/^4$/);
  });

  it('envio único: dois envios seguidos criam uma só ação e o botão mostra "Salvando…"', async () => {
    await abrir();
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    const recebidos: ProximaAcaoRequest[] = [];
    server.use(
      http.post(`${API}/obras/:obraId/proximas-acoes`, async ({ request }) => {
        recebidos.push((await request.json()) as ProximaAcaoRequest);
        await portao;
        return HttpResponse.json({ ...ATRASADA, id: '60000000-0000-0000-0000-0000000000bb' }, { status: 201 });
      }),
    );
    const u = user();
    const dialog = await abrirNova(u);
    preencher(dialog, 'Descrição', 'Uma vez só');
    const form = dialog.querySelector('form') as HTMLFormElement;

    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(await within(dialog).findByRole('button', { name: 'Salvando…' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    liberar();

    await semDialogo();
    expect(recebidos).toHaveLength(1);
  });
});

describe('Próximas ações - validação local (nada é enviado)', () => {
  it('descrição obrigatória (vazia ou só espaços)', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNova(u);

    await enviarNova(u, dialog);
    expect(await within(dialog).findByText('Informe a descrição da ação.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Descrição')).toHaveAttribute('aria-invalid', 'true');

    preencher(dialog, 'Descrição', '    ');
    await enviarNova(u, dialog);
    expect(await within(dialog).findByText('Informe a descrição da ação.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
    expect(screen.getByRole('dialog', { name: 'Adicionar ação' })).toBeInTheDocument();
  });

  it('descrição: 300 caracteres passam; 301 são recusados', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', 'a'.repeat(301));
    await enviarNova(u, dialog);
    expect(await within(dialog).findByText('A descrição aceita no máximo 300 caracteres.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Descrição', 'a'.repeat(300));
    await enviarNova(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.descricao).toHaveLength(300);
  });

  it('descrição de 300 caracteres mais espaços nas pontas passa (o limite vale depois de aparar)', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', `  ${'a'.repeat(300)}  `);
    await enviarNova(u, dialog);

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.descricao).toHaveLength(300);
  });

  it('responsável: 120 caracteres passam; 121 são recusados', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', 'Algo');
    preencher(dialog, 'Responsável', 'r'.repeat(121));
    await enviarNova(u, dialog);
    expect(await within(dialog).findByText('O responsável aceita no máximo 120 caracteres.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Responsável', 'r'.repeat(120));
    await enviarNova(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.responsavel).toHaveLength(120);
  });

  it('os campos limitam a digitação (maxlength 300 e 120)', async () => {
    await abrir();
    const dialog = await abrirNova(user());

    expect(within(dialog).getByLabelText('Descrição')).toHaveAttribute('maxlength', '300');
    expect(within(dialog).getByLabelText('Responsável')).toHaveAttribute('maxlength', '120');
  });

  it('prazo fora de 2000 a 2100 é recusado; 2000-01-01 e 2100-12-31 passam', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', 'Algo');
    preencher(dialog, 'Prazo', '1999-12-31');
    await enviarNova(u, dialog);
    expect(await within(dialog).findByText('O prazo deve estar entre 2000 e 2100.')).toBeInTheDocument();

    preencher(dialog, 'Prazo', '2101-01-01');
    await enviarNova(u, dialog);
    expect(await within(dialog).findByText('O prazo deve estar entre 2000 e 2100.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Prazo', '2000-01-01');
    await enviarNova(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.prazo).toBe('2000-01-01');
  });

  it('o campo de prazo é uma data com mínimo e máximo do contrato', async () => {
    await abrir();
    const dialog = await abrirNova(user());
    const prazo = within(dialog).getByLabelText('Prazo');

    expect(prazo).toHaveAttribute('type', 'date');
    expect(prazo).toHaveAttribute('min', '2000-01-01');
    expect(prazo).toHaveAttribute('max', '2100-12-31');
  });

  it('caracteres de controle (tabulação) em descrição e responsável são recusados', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', 'Com\ttab');
    preencher(dialog, 'Responsável', 'Resp\tx');
    await enviarNova(u, dialog);

    expect(await within(dialog).findByText('A descrição contém caracteres inválidos.')).toBeInTheDocument();
    expect(within(dialog).getByText('O responsável contém caracteres inválidos.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });
});

describe('Próximas ações - editar', () => {
  it('abre preenchido com a ação; PUT completo (quatro campos); fecha, avisa e a linha muda', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, FUTURA.descricao);
    expect(within(dialog).getByLabelText('Descrição')).toHaveValue(FUTURA.descricao);
    expect(within(dialog).getByLabelText('Responsável')).toHaveValue('Equipe de estrutura');
    expect(within(dialog).getByLabelText('Prazo')).toHaveValue('2027-01-15');
    expect(within(dialog).getByLabelText('Status')).toHaveValue('pendente');

    preencher(dialog, 'Descrição', 'Agendar a concretagem da laje');
    preencher(dialog, 'Prazo', '2027-01-20');
    await u.selectOptions(within(dialog).getByLabelText('Status'), 'em_andamento');
    await salvar(u, dialog);

    await semDialogo();
    expect(await screen.findByText('Ação atualizada.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        id: FUTURA.id,
        body: {
          descricao: 'Agendar a concretagem da laje',
          responsavel: 'Equipe de estrutura',
          prazo: '2027-01-20',
          status: 'em_andamento',
        },
      },
    ]);
    const linha = (await within(screen.getByRole('table')).findByTitle('Agendar a concretagem da laje')).closest(
      'tr',
    ) as HTMLElement;
    expect(within(linha).getAllByRole('cell')[2]).toHaveTextContent('20/01/2027');
    expect(within(linha).getAllByRole('cell')[3]).toHaveTextContent('Em andamento');
  });

  it('ação sem responsável e sem prazo abre com campos vazios e reenvia null (não string vazia)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, SEM_PRAZO.descricao);
    expect(within(dialog).getByLabelText('Responsável')).toHaveValue('');
    expect(within(dialog).getByLabelText('Prazo')).toHaveValue('');
    preencher(dialog, 'Descrição', 'Revisar o projeto hidráulico e elétrico');
    await salvar(u, dialog);

    await semDialogo();
    expect(api.puts).toEqual([
      {
        id: SEM_PRAZO.id,
        body: {
          descricao: 'Revisar o projeto hidráulico e elétrico',
          responsavel: null,
          prazo: null,
          status: 'pendente',
        },
      },
    ]);
  });

  it('esvaziar responsável e prazo limpa os dois valores (null no PUT) e a linha volta a "—" e "Sem prazo"', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, ATRASADA.descricao);
    preencher(dialog, 'Responsável', '');
    preencher(dialog, 'Prazo', '');
    await salvar(u, dialog);

    await semDialogo();
    expect(api.puts[0]?.body).toMatchObject({ responsavel: null, prazo: null, status: 'em_andamento' });
    await waitFor(() => {
      const linha = within(screen.getByRole('table')).getByTitle(ATRASADA.descricao).closest('tr') as HTMLElement;
      expect(within(linha).getAllByRole('cell')[1]).toHaveTextContent(/^—$/);
      expect(within(linha).getAllByRole('cell')[2]).toHaveTextContent(/^Sem prazo$/);
    });
  });

  it('as mesmas validações valem na edição (descrição vazia não envia)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, ATRASADA.descricao);
    preencher(dialog, 'Descrição', '');
    await salvar(u, dialog);

    expect(await within(dialog).findByText('Informe a descrição da ação.')).toBeInTheDocument();
    expect(api.puts).toHaveLength(0);
  });

  it('cancelar não envia nada e descarta o que foi digitado', async () => {
    const api = await abrir();
    const u = user();

    let dialog = await abrirEdicao(u, FUTURA.descricao);
    preencher(dialog, 'Descrição', 'Outro texto');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    expect(api.puts).toHaveLength(0);

    dialog = await abrirEdicao(u, FUTURA.descricao);
    expect(within(dialog).getByLabelText('Descrição')).toHaveValue(FUTURA.descricao);
  });

  it('abrir a nova ação depois de editar não herda os valores da edição', async () => {
    await abrir();
    const u = user();

    const edicao = await abrirEdicao(u, FUTURA.descricao);
    await u.click(within(edicao).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();

    const nova = await abrirNova(u);
    expect(within(nova).getByLabelText('Descrição')).toHaveValue('');
    expect(within(nova).getByLabelText('Responsável')).toHaveValue('');
  });
});

describe('Próximas ações - erros da API dentro do diálogo', () => {
  it('400 por campo (chaves PascalCase): cada mensagem no seu campo, foco no primeiro, diálogo aberto', async () => {
    const api = await abrir();
    server.use(
      http.post(`${API}/obras/:obraId/proximas-acoes`, () =>
        erroJson(400, {
          title: 'One or more validation errors occurred.',
          status: 400,
          errors: { Descricao: ['A descrição é inválida.'], Responsavel: ['O responsável é inválido.'] },
        }),
      ),
    );
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', 'Algo');
    preencher(dialog, 'Responsável', 'Alguém');
    await enviarNova(u, dialog);

    expect(await within(dialog).findByText('A descrição é inválida.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Descrição')).toHaveAccessibleDescription(/A descrição é inválida\./);
    expect(within(dialog).getByLabelText('Responsável')).toHaveAccessibleDescription(/O responsável é inválido\./);
    await waitFor(() => expect(within(dialog).getByLabelText('Descrição')).toHaveFocus());
    expect(screen.getByRole('dialog', { name: 'Adicionar ação' })).toBeInTheDocument();
    expect(screen.queryByText('Ação adicionada.')).not.toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('400 no prazo e no status: mensagens nos campos certos', async () => {
    await abrir();
    server.use(
      http.put(`${API}/obras/:obraId/proximas-acoes/:id`, () =>
        erroJson(400, {
          status: 400,
          errors: {
            Prazo: ['O prazo deve estar entre 2000-01-01 e 2100-12-31.'],
            Status: ['O status deve ser pendente, em_andamento ou concluida.'],
          },
        }),
      ),
    );
    const u = user();
    const dialog = await abrirEdicao(u, FUTURA.descricao);

    await salvar(u, dialog);

    expect(await within(dialog).findByText(/O prazo deve estar entre 2000-01-01 e 2100-12-31\./)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Prazo')).toHaveAccessibleDescription(/O prazo deve estar entre/);
    expect(within(dialog).getByLabelText('Status')).toHaveAccessibleDescription(/O status deve ser/);
  });

  it('400 sem campo conhecido: mensagem geral no topo do diálogo', async () => {
    await abrir();
    server.use(
      http.post(`${API}/obras/:obraId/proximas-acoes`, () =>
        erroJson(400, { status: 400, errors: { Geral: ['Dados recusados pelo servidor.'] } }),
      ),
    );
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', 'Algo');
    await enviarNova(u, dialog);

    expect(await within(dialog).findByText('Dados recusados pelo servidor.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar ação' })).toBeInTheDocument();
  });

  it('400 no PUT: corrigir e reenviar funciona', async () => {
    await abrir();
    let recusar = true;
    server.use(
      http.put(`${API}/obras/:obraId/proximas-acoes/:id`, async ({ request }) => {
        if (recusar) return erroJson(400, { status: 400, errors: { Descricao: ['A descrição é inválida.'] } });
        return HttpResponse.json({ ...FUTURA, ...((await request.json()) as object), status: 'Pendente' });
      }),
    );
    const u = user();
    const dialog = await abrirEdicao(u, FUTURA.descricao);

    await salvar(u, dialog);
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Descrição')).toHaveAccessibleDescription(/A descrição é inválida\./),
    );

    recusar = false;
    await salvar(u, dialog);
    await semDialogo();
    expect(await screen.findByText('Ação atualizada.')).toBeInTheDocument();
  });

  it('409 ao salvar: a mensagem da API aparece no diálogo, que continua aberto e permite tentar de novo', async () => {
    await abrir();
    server.use(
      http.put(`${API}/obras/:obraId/proximas-acoes/:id`, () =>
        erroJson(409, { message: 'A ação foi alterada por outra pessoa.' }),
      ),
    );
    const u = user();
    const dialog = await abrirEdicao(u, FUTURA.descricao);

    await salvar(u, dialog);

    expect(await within(dialog).findByText('A ação foi alterada por outra pessoa.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar ação' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
    expect(screen.queryByText('Ação atualizada.')).not.toBeInTheDocument();
  });

  it('500 ao salvar: código do suporte dentro do diálogo, que continua aberto', async () => {
    await abrir();
    server.use(http.put(`${API}/obras/:obraId/proximas-acoes/:id`, () => erro500('req-acoes-put')));
    const u = user();
    const dialog = await abrirEdicao(u, FUTURA.descricao);

    await salvar(u, dialog);

    expect(await within(dialog).findByText('Código para o suporte: req-acoes-put')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar ação' })).toBeInTheDocument();
    expect(screen.queryByText('Ação atualizada.')).not.toBeInTheDocument();
  });

  it('500 ao criar: código do suporte, nada é adicionado e o botão volta a ficar ativo', async () => {
    await abrir();
    server.use(http.post(`${API}/obras/:obraId/proximas-acoes`, () => erro500('req-acoes-post')));
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', 'Algo');
    await enviarNova(u, dialog);

    expect(await within(dialog).findByText('Código para o suporte: req-acoes-post')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Adicionar ação' })).toBeEnabled();
    expect(screen.queryByText('Ação adicionada.')).not.toBeInTheDocument();
  });

  it('403 ao criar: aviso de permissão no diálogo', async () => {
    await abrir();
    server.use(http.post(`${API}/obras/:obraId/proximas-acoes`, () => erroJson(403)));
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', 'Algo');
    await enviarNova(u, dialog);

    expect(await within(dialog).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar ação' })).toBeInTheDocument();
  });

  it('404 ao editar (removida por outra pessoa): mensagem no diálogo e a lista é recarregada sem a ação', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirEdicao(u, FUTURA.descricao);
    const antes = api.gets;
    api.definir([ATRASADA]);

    await salvar(u, dialog);

    expect(
      await within(dialog).findByText('Ação não encontrada: ela pode ter sido removida. Feche e confira a lista.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar ação' })).toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() => expect(screen.queryByRole('button', { name: `Editar ${FUTURA.descricao}` })).toBeNull());
  });

  it('404 da obra ao criar: o aviso aparece no diálogo, que continua aberto', async () => {
    await abrir();
    server.use(http.post(`${API}/obras/:obraId/proximas-acoes`, () => erroJson(404)));
    const u = user();
    const dialog = await abrirNova(u);

    preencher(dialog, 'Descrição', 'Algo');
    await enviarNova(u, dialog);

    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar ação' })).toBeInTheDocument();
  });
});

describe('Próximas ações - foco ao fechar os diálogos', () => {
  it('adicionar: Esc, Cancelar e salvar devolvem o foco ao botão "Adicionar ação"', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Adicionar ação' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Adicionar ação' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Adicionar ação' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Adicionar ação' });
    preencher(dialog, 'Descrição', 'Algo');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar ação' }));
    await semDialogo();
    expect(await screen.findByText('Ação adicionada.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('editar: Esc, Cancelar e salvar devolvem o foco ao "Editar" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: `Editar ${FUTURA.descricao}` });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Editar ação' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Editar ação' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Editar ação' });
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await semDialogo();
    expect(await screen.findByText('Ação atualizada.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
    expect(screen.getByRole('button', { name: `Editar ${SEM_PRAZO.descricao}` })).not.toHaveFocus();
  });
});
