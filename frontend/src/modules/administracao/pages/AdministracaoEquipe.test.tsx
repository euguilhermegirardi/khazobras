import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { EquipeMembro } from '@/interfaces/administracao';
import {
  EMPRESA_PREENCHIDA,
  empresaGet,
  EQUIPE_TRES,
  equipeApi,
  erro500,
  erroJson,
  JOAO,
  MARIA,
  PEDRO,
  ROTA,
} from '@/test/administracao';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

const linha = (tabela: HTMLElement, nome: string) => within(tabela).getByText(nome).closest('tr') as HTMLElement;

/** Abre a tela com a equipe informada (a empresa vem preenchida: a tela sempre pede as duas). */
async function abrir(equipe: EquipeMembro[] = EQUIPE_TRES) {
  const api = equipeApi(equipe);
  server.use(empresaGet(EMPRESA_PREENCHIDA), ...api.handlers);
  renderApp(ROTA, 'Admin');
  if (equipe.length > 0) await screen.findByRole('table');
  else await screen.findByText('Nenhum colaborador cadastrado');
  return api;
}

async function abrirNovo(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: 'Adicionar colaborador' }));
  return screen.findByRole('dialog', { name: 'Adicionar colaborador' });
}

async function abrirEdicao(u: ReturnType<typeof user>, nome: string) {
  await u.click(screen.getByRole('button', { name: `Editar ${nome}` }));
  return screen.findByRole('dialog', { name: 'Editar colaborador' });
}

describe('Administração - equipe: quatro estados', () => {
  it('carregando: mostra o estado de espera e esconde o botão de adicionar', async () => {
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      empresaGet(),
      http.get(`${API}/equipe`, async () => {
        await portao;
        return HttpResponse.json(EQUIPE_TRES);
      }),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Carregando equipe…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar colaborador' })).not.toBeInTheDocument();
    liberar();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar colaborador' })).toBeInTheDocument();
  });

  it('vazia: mostra o estado vazio com instrução e o botão de adicionar, sem erro', async () => {
    await abrir([]);

    expect(screen.getByText('Nenhum colaborador cadastrado')).toBeInTheDocument();
    expect(screen.getByText(/Use “Adicionar colaborador”/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar colaborador' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('erro 500: mensagem com o código do suporte, sem botão de adicionar; "Tentar novamente" recarrega', async () => {
    let falhar = true;
    server.use(
      empresaGet(),
      http.get(`${API}/equipe`, () => (falhar ? erro500('req-eq-1') : HttpResponse.json(EQUIPE_TRES))),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Código para o suporte: req-eq-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar colaborador' })).not.toBeInTheDocument();

    falhar = false;
    await user().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar colaborador' })).toBeInTheDocument();
  });

  it('sucesso: colunas, valor em R$ pt-BR, "—" para o que é null e situação como selo', async () => {
    await abrir();
    const tabela = screen.getByRole('table');

    for (const coluna of ['Nome', 'Função', 'Contato', 'Valor diária (R$)', 'Status', 'Ações']) {
      expect(within(tabela).getByRole('columnheader', { name: coluna })).toBeInTheDocument();
    }
    expect(linha(tabela, 'João Silva')).toHaveTextContent('Pedreiro');
    expect(linha(tabela, 'João Silva')).toHaveTextContent('11 90000-0000');
    expect(linha(tabela, 'João Silva')).toHaveTextContent('R$ 200,00');
    expect(linha(tabela, 'João Silva')).toHaveTextContent('Ativo');
    expect(linha(tabela, 'Pedro Alves')).toHaveTextContent('R$ 1.234,50');

    const maria = linha(tabela, 'Maria Souza');
    expect(within(maria).getAllByText('—')).toHaveLength(3);
    expect(maria).toHaveTextContent('Inativo');
    expect(maria).not.toHaveTextContent('R$');
  });

  it('valor 0 aparece como R$ 0,00 (não confundir com null)', async () => {
    await abrir([{ ...JOAO, valorDiaria: 0 }]);
    const tabela = screen.getByRole('table');

    expect(linha(tabela, 'João Silva')).toHaveTextContent('R$ 0,00');
    expect(within(linha(tabela, 'João Silva')).queryByText('—')).not.toBeInTheDocument();
  });

  it('o nome longo fica inteiro no title (a célula trunca)', async () => {
    const longo = 'João da Silva Pereira com nome bem comprido para testar o corte da coluna';
    await abrir([{ ...JOAO, nome: longo }]);

    expect(screen.getByTitle(longo)).toBeInTheDocument();
  });
});

describe('Administração - equipe: adicionar', () => {
  it('cria com sucesso: POST com o corpo do backend (status snake_case), fecha, avisa e a lista mostra o novo (resposta PascalCase)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), '  Carlos Lima ');
    await u.type(within(dialog).getByLabelText('Função'), 'Eletricista');
    await u.type(within(dialog).getByLabelText('Valor da diária (R$)'), '200,50');
    await u.selectOptions(within(dialog).getByLabelText('Status'), 'inativo');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Colaborador adicionado.')).toBeInTheDocument();
    expect(api.posts).toEqual([
      { nome: 'Carlos Lima', funcao: 'Eletricista', contato: null, valorDiaria: 200.5, status: 'inativo' },
    ]);
    const tabela = await screen.findByRole('table');
    await waitFor(() => expect(within(tabela).getByText('Carlos Lima')).toBeInTheDocument());
    expect(linha(tabela, 'Carlos Lima')).toHaveTextContent('R$ 200,50');
    expect(linha(tabela, 'Carlos Lima')).toHaveTextContent('Inativo');
  });

  it('só o nome é obrigatório: o resto vai como null e o status padrão é "ativo"', async () => {
    const api = await abrir([]);
    const u = user();

    const dialog = await abrirNovo(u);
    expect(within(dialog).getByLabelText('Status')).toHaveValue('ativo');
    await u.type(within(dialog).getByLabelText('Nome'), 'Carlos Lima');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    await screen.findByText('Colaborador adicionado.');
    expect(api.posts).toEqual([
      { nome: 'Carlos Lima', funcao: null, contato: null, valorDiaria: null, status: 'ativo' },
    ]);
  });

  it('o status "Ativo" da resposta (PascalCase) vira selo "Ativo" na lista', async () => {
    await abrir([]);
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Carlos Lima');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    const tabela = await screen.findByRole('table');
    expect(linha(tabela, 'Carlos Lima')).toHaveTextContent('Ativo');
  });

  it('o diálogo começa vazio a cada abertura (nada do cancelamento anterior fica)', async () => {
    await abrir();
    const u = user();

    let dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Rascunho');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    dialog = await abrirNovo(u);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('');
  });

  it('erro de API (500) aparece dentro do diálogo, com o código do suporte, e o que foi digitado continua', async () => {
    server.use(
      empresaGet(),
      http.get(`${API}/equipe`, () => HttpResponse.json(EQUIPE_TRES)),
      http.post(`${API}/equipe`, () => erro500('req-post-7')),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Carlos Lima');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    expect(await within(dialog).findByText('Código para o suporte: req-post-7')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar colaborador' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Carlos Lima');
    expect(screen.queryByText('Colaborador adicionado.')).not.toBeInTheDocument();
  });

  it('403 dentro do diálogo: mensagem de permissão e o diálogo continua aberto', async () => {
    server.use(
      empresaGet(),
      http.get(`${API}/equipe`, () => HttpResponse.json(EQUIPE_TRES)),
      http.post(`${API}/equipe`, () => erroJson(403)),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Carlos Lima');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    expect(await within(dialog).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
  });

  it('400 por campo: a mensagem do servidor aparece no campo (Nome e ValorDiaria), sem fechar', async () => {
    server.use(
      empresaGet(),
      http.get(`${API}/equipe`, () => HttpResponse.json(EQUIPE_TRES)),
      http.post(`${API}/equipe`, () =>
        erroJson(400, {
          errors: {
            Nome: ['O nome já está em uso.'],
            ValorDiaria: ['O valor da diária deve ser maior ou igual a zero.'],
          },
        }),
      ),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Carlos Lima');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    await waitFor(() =>
      expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription('O nome já está em uso.'),
    );
    expect(within(dialog).getByLabelText('Valor da diária (R$)')).toHaveAccessibleDescription(
      'O valor da diária deve ser maior ou igual a zero.',
    );
    expect(screen.getByRole('dialog', { name: 'Adicionar colaborador' })).toBeInTheDocument();
  });
});

describe('Administração - equipe: validação no navegador (nada é enviado)', () => {
  it('nome vazio é recusado', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    await waitFor(() => expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription('Informe o nome.'));
    expect(api.posts).toHaveLength(0);
  });

  it.each([
    ['Nome', 151],
    ['Função', 101],
    ['Contato', 151],
  ])('%s acima do limite (%i caracteres) é recusado', async (rotulo, tamanho) => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Carlos');
    await u.clear(within(dialog).getByLabelText(rotulo));
    await u.click(within(dialog).getByLabelText(rotulo));
    await u.paste('x'.repeat(tamanho));
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    await waitFor(() => expect(within(dialog).getByLabelText(rotulo)).toBeInvalid());
    expect(within(dialog).getByLabelText(rotulo)).toHaveAccessibleDescription(/aceita no máximo/);
    expect(api.posts).toHaveLength(0);
  });

  it.each([
    ['vírgula', '200,5', 200.5],
    ['ponto', '200.50', 200.5],
    ['inteiro', '200', 200],
    ['zero', '0', 0],
    ['duas casas com vírgula', '1234,56', 1234.56],
    ['no limite', '9999999999,99', 9999999999.99],
  ])('valor da diária aceito: %s (%s)', async (_nome, texto, esperado) => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Carlos');
    await u.type(within(dialog).getByLabelText('Valor da diária (R$)'), texto);
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    await screen.findByText('Colaborador adicionado.');
    expect(api.posts[0]?.valorDiaria).toBe(esperado);
  });

  it.each([
    ['negativo', '-1'],
    ['três casas', '10,123'],
    ['letras', 'abc'],
    ['milhar com ponto e vírgula', '1.234,56'],
    ['acima do limite', '10000000000'],
  ])('valor da diária recusado: %s (%s)', async (_nome, texto) => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Carlos');
    await u.type(within(dialog).getByLabelText('Valor da diária (R$)'), texto);
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar colaborador' }));

    await waitFor(() => expect(within(dialog).getByLabelText('Valor da diária (R$)')).toBeInvalid());
    expect(api.posts).toHaveLength(0);
  });
});

describe('Administração - equipe: editar', () => {
  it('abre preenchido (valor em pt-BR, situação atual), envia PUT no id certo e atualiza a lista', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, 'João Silva');
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('João Silva');
    expect(within(dialog).getByLabelText('Função')).toHaveValue('Pedreiro');
    expect(within(dialog).getByLabelText('Contato')).toHaveValue('11 90000-0000');
    expect(within(dialog).getByLabelText('Valor da diária (R$)')).toHaveValue('200,00');
    expect(within(dialog).getByLabelText('Status')).toHaveValue('ativo');

    await u.clear(within(dialog).getByLabelText('Valor da diária (R$)'));
    await u.type(within(dialog).getByLabelText('Valor da diária (R$)'), '250,75');
    await u.selectOptions(within(dialog).getByLabelText('Status'), 'inativo');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Colaborador atualizado.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        id: JOAO.id,
        body: {
          nome: 'João Silva',
          funcao: 'Pedreiro',
          contato: '11 90000-0000',
          valorDiaria: 250.75,
          status: 'inativo',
        },
      },
    ]);
    const tabela = screen.getByRole('table');
    await waitFor(() => expect(linha(tabela, 'João Silva')).toHaveTextContent('R$ 250,75'));
    expect(linha(tabela, 'João Silva')).toHaveTextContent('Inativo');
  });

  it('colaborador com campos null abre com campos vazios e salva null (substituição completa)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, 'Maria Souza');
    expect(within(dialog).getByLabelText('Função')).toHaveValue('');
    expect(within(dialog).getByLabelText('Contato')).toHaveValue('');
    expect(within(dialog).getByLabelText('Valor da diária (R$)')).toHaveValue('');
    expect(within(dialog).getByLabelText('Status')).toHaveValue('inativo');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await screen.findByText('Colaborador atualizado.');
    expect(api.puts).toEqual([
      {
        id: MARIA.id,
        body: { nome: 'Maria Souza', funcao: null, contato: null, valorDiaria: null, status: 'inativo' },
      },
    ]);
  });

  it('o status é sempre enviado no PUT (obrigatório na edição)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, 'Pedro Alves');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await screen.findByText('Colaborador atualizado.');
    expect(api.puts[0]?.body.status).toBe('ativo');
    expect(api.puts[0]?.body.valorDiaria).toBe(1234.5);
  });

  it('404 (removido por outra pessoa): mensagem clara no diálogo, que continua aberto, e a lista é recarregada', async () => {
    const lista = equipeApi(EQUIPE_TRES);
    server.use(
      empresaGet(),
      lista.lista.handler,
      http.put(`${API}/equipe/:id`, () => {
        lista.lista.definir([JOAO, MARIA]);
        return erroJson(404);
      }),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();

    const dialog = await abrirEdicao(u, 'Pedro Alves');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText(/Colaborador não encontrado/)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar colaborador' })).toBeInTheDocument();
    expect(screen.queryByText('Colaborador atualizado.')).not.toBeInTheDocument();
    await waitFor(() => expect(lista.lista.gets).toBeGreaterThanOrEqual(2));
  });

  it('erro 500 dentro do diálogo de edição, com o código do suporte', async () => {
    server.use(
      empresaGet(),
      http.get(`${API}/equipe`, () => HttpResponse.json(EQUIPE_TRES)),
      http.put(`${API}/equipe/:id`, () => erro500('req-put-3')),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();

    const dialog = await abrirEdicao(u, 'João Silva');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText('Código para o suporte: req-put-3')).toBeInTheDocument();
  });

  it('o diálogo de edição não vaza dados do colaborador anterior ao abrir outro', async () => {
    await abrir();
    const u = user();

    let dialog = await abrirEdicao(u, 'João Silva');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    dialog = await abrirEdicao(u, 'Pedro Alves');
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Pedro Alves');
    expect(within(dialog).getByLabelText('Valor da diária (R$)')).toHaveValue('1234,50');
  });
});

describe('Administração - equipe: remover', () => {
  it('pede confirmação com o nome e só apaga (DELETE) depois de confirmar', async () => {
    const api = await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover João Silva' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover colaborador' });
    expect(dialog).toHaveTextContent('Remover João Silva da equipe?');
    expect(dialog).toHaveTextContent('definitiva');
    expect(api.deletes).toHaveLength(0);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Colaborador removido.')).toBeInTheDocument();
    expect(api.deletes).toEqual([JOAO.id]);
    const tabela = screen.getByRole('table');
    await waitFor(() => expect(within(tabela).queryByText('João Silva')).not.toBeInTheDocument());
    expect(within(tabela).getByText('Maria Souza')).toBeInTheDocument();
  });

  it('cancelar não chama a API e a linha continua', async () => {
    const api = await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover Maria Souza' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover colaborador' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.deletes).toHaveLength(0);
    expect(screen.getByText('Maria Souza')).toBeInTheDocument();
  });

  it('Esc também cancela sem chamar a API', async () => {
    const api = await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover Maria Souza' }));
    await screen.findByRole('dialog', { name: 'Remover colaborador' });
    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.deletes).toHaveLength(0);
  });

  it('remover o último colaborador leva ao estado vazio', async () => {
    await abrir([JOAO]);
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover João Silva' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover colaborador' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await screen.findByText('Nenhum colaborador cadastrado')).toBeInTheDocument();
  });

  it('404 ao remover (já removido): mensagem clara dentro do diálogo, que continua aberto, e a lista é recarregada', async () => {
    const lista = equipeApi(EQUIPE_TRES);
    server.use(
      empresaGet(),
      lista.lista.handler,
      http.delete(`${API}/equipe/:id`, () => {
        lista.lista.definir([MARIA, PEDRO]);
        return erroJson(404);
      }),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover João Silva' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover colaborador' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await within(dialog).findByText(/Colaborador não encontrado/)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Remover colaborador' })).toBeInTheDocument();
    expect(screen.queryByText('Colaborador removido.')).not.toBeInTheDocument();
    await waitFor(() => expect(lista.lista.gets).toBeGreaterThanOrEqual(2));
  });

  it('500 ao remover: erro com código do suporte dentro do diálogo e a linha continua', async () => {
    server.use(
      empresaGet(),
      http.get(`${API}/equipe`, () => HttpResponse.json(EQUIPE_TRES)),
      http.delete(`${API}/equipe/:id`, () => erro500('req-del-5')),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('table');
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover João Silva' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover colaborador' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await within(dialog).findByText('Código para o suporte: req-del-5')).toBeInTheDocument();
    expect(screen.queryByText('Colaborador removido.')).not.toBeInTheDocument();
  });
});
