import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Prestador } from '@/interfaces/prestadores';
import { renderApp } from '@/test/helpers';
import {
  CARLOS,
  erro500,
  erroJson,
  JOAO,
  MARCOS,
  OBRA_ID,
  PRESTADORES_TRES,
  prestadoresApi,
  ROTA,
} from '@/test/prestadores';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir(lista: Prestador[] = PRESTADORES_TRES) {
  const api = prestadoresApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirNovo(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: 'Adicionar' }));
  return screen.findByRole('dialog', { name: 'Adicionar prestador' });
}

async function abrirEdicao(u: ReturnType<typeof user>, nome: string) {
  await u.click(screen.getByRole('button', { name: `Editar ${nome}` }));
  return screen.findByRole('dialog', { name: 'Editar prestador' });
}

const preencher = (dialog: HTMLElement, rotulo: string, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

const VALOR = 'Valor do contrato (R$)';
const MSG_VALOR = 'Informe um valor de zero ou mais, com até 2 casas decimais (ex.: 15000,50).';

const enviarNovo = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Adicionar prestador' }));

const salvar = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

const linhaDe = (nome: string) => within(screen.getByRole('table')).getByText(nome).closest('tr') as HTMLElement;

describe('Prestadores - adicionar', () => {
  it('só o nome: POST com o corpo completo (vazios como null, sem obraId), 201, fecha, avisa e lista o novo', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), '  Gesseiro Lima ');
    await enviarNovo(u, dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Prestador adicionado.')).toBeInTheDocument();
    expect(api.posts).toEqual([{ nome: 'Gesseiro Lima', funcao: null, valorContrato: null }]);
    expect(api.obras).toContain(OBRA_ID);
    await waitFor(() => expect(within(screen.getByRole('table')).getByText('Gesseiro Lima')).toBeInTheDocument());
  });

  it('todos os campos: textos aparados e o valor vai como número', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Gesseiro Lima');
    await u.type(within(dialog).getByLabelText('Função'), ' Gesseiro ');
    await u.type(within(dialog).getByLabelText(VALOR), ' 8000,75 ');
    await enviarNovo(u, dialog);

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]).toEqual({ nome: 'Gesseiro Lima', funcao: 'Gesseiro', valorContrato: 8000.75 });
    expect(await screen.findByText('Prestador adicionado.')).toBeInTheDocument();
    await waitFor(() => expect(linhaDe('Gesseiro Lima')).toHaveTextContent('R$ 8.000,75'));
  });

  it('o diálogo abre vazio, com a dica do valor', async () => {
    await abrir();
    const dialog = await abrirNovo(user());

    expect(within(dialog).getByLabelText('Nome')).toHaveValue('');
    expect(within(dialog).getByLabelText('Função')).toHaveValue('');
    expect(within(dialog).getByLabelText(VALOR)).toHaveValue('');
    expect(within(dialog).getByLabelText(VALOR)).toHaveAccessibleDescription(/15000,50/);
  });
});

describe('Prestadores - validação local (nada é enviado)', () => {
  it('nome obrigatório (vazio ou só espaços)', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('Informe o nome do prestador.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveAttribute('aria-invalid', 'true');

    preencher(dialog, 'Nome', '    ');
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('Informe o nome do prestador.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('nome com 150 caracteres passa; com 151 é recusado', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'a'.repeat(151));
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('O nome aceita no máximo 150 caracteres.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Nome', 'a'.repeat(150));
    await enviarNovo(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.nome).toHaveLength(150);
  });

  it('função com 100 caracteres passa; com 101 é recusada', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Prestador X');
    preencher(dialog, 'Função', 'f'.repeat(101));
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('A função aceita no máximo 100 caracteres.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Função', 'f'.repeat(100));
    await enviarNovo(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.funcao).toHaveLength(100);
  });

  it('caracteres de controle (tabulação) em nome e função são recusados', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Nome\tcom tab');
    preencher(dialog, 'Função', 'função\tcom tab');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O nome contém caracteres inválidos.')).toBeInTheDocument();
    expect(within(dialog).getByText('A função contém caracteres inválidos.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it.each([
    ['negativo', '-1'],
    ['negativo com vírgula', '-0,50'],
    ['3 casas decimais (vírgula)', '10,123'],
    ['3 casas decimais (ponto)', '10.123'],
    ['letras', 'abc'],
    ['número com letras', '12a'],
    ['notação científica', '1e5'],
  ])('valor do contrato %s (%s) é recusado e nada é enviado', async (_nome, valor) => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Prestador X');
    preencher(dialog, VALOR, valor);
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText(MSG_VALOR)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(VALOR)).toHaveAttribute('aria-invalid', 'true');
    expect(api.posts).toHaveLength(0);
  });

  it.each([
    ['vírgula', '15000,50', 15000.5],
    ['ponto', '15000.50', 15000.5],
    ['inteiro', '8000', 8000],
    ['uma casa', '10,5', 10.5],
    ['zero', '0', 0],
    ['zero com casas', '0,00', 0],
    ['limite máximo', '999999999999,99', 999999999999.99],
  ])('valor do contrato com %s (%s) é aceito e vai como número', async (_nome, valor, esperado) => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Prestador X');
    preencher(dialog, VALOR, valor);
    await enviarNovo(u, dialog);

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.valorContrato).toBe(esperado);
  });

  it('valor acima de 999.999.999.999,99 é recusado pelo limite', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Prestador X');
    preencher(dialog, VALOR, '1000000000000');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O valor do contrato excede o limite permitido.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('valor só com espaços é "sem valor": vai null', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Prestador X');
    preencher(dialog, VALOR, '   ');
    await enviarNovo(u, dialog);

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.valorContrato).toBeNull();
  });
});

describe('Prestadores - editar', () => {
  it('abre preenchido; PUT com TODOS os campos, sem obraId; fecha, avisa e a linha muda', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, CARLOS.nome);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue(CARLOS.nome);
    expect(within(dialog).getByLabelText('Função')).toHaveValue('Pedreiro');
    expect(within(dialog).getByLabelText(VALOR)).toHaveValue('15000,5');

    preencher(dialog, 'Função', 'Mestre de obras');
    await salvar(u, dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Prestador atualizado.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      { id: CARLOS.id, body: { nome: CARLOS.nome, funcao: 'Mestre de obras', valorContrato: 15000.5 } },
    ]);
    expect(api.obras).toContain(OBRA_ID);
    await waitFor(() => expect(linhaDe(CARLOS.nome)).toHaveTextContent('Mestre de obras'));
  });

  it('prestador com campos null abre vazio; salvar sem mexer manda null (substituição completa)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, JOAO.nome);
    expect(within(dialog).getByLabelText('Função')).toHaveValue('');
    expect(within(dialog).getByLabelText(VALOR)).toHaveValue('');
    await salvar(u, dialog);

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({ nome: JOAO.nome, funcao: null, valorContrato: null });
  });

  it('esvaziar campos preenchidos manda null', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, MARCOS.nome);
    preencher(dialog, 'Função', '  ');
    preencher(dialog, VALOR, '');
    await salvar(u, dialog);

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({ nome: MARCOS.nome, funcao: null, valorContrato: null });
  });

  it('zerar o valor ("0") manda 0, não null', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, MARCOS.nome);
    preencher(dialog, VALOR, '0');
    await salvar(u, dialog);

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body.valorContrato).toBe(0);
  });

  it('cancelar não envia nada e descarta o que foi digitado', async () => {
    const api = await abrir();
    const u = user();

    let dialog = await abrirEdicao(u, CARLOS.nome);
    preencher(dialog, 'Nome', 'Outro nome');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.puts).toHaveLength(0);

    dialog = await abrirEdicao(u, CARLOS.nome);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue(CARLOS.nome);
  });
});

describe('Prestadores - erros da API dentro do diálogo', () => {
  it('400 por campo: cada mensagem vai ao seu campo (chaves PascalCase) e o diálogo continua aberto', async () => {
    const api = await abrir();
    server.use(
      http.post(`${API}/obras/:obraId/prestadores`, () =>
        erroJson(400, {
          title: 'One or more validation errors occurred.',
          status: 400,
          errors: {
            Nome: ['O nome é obrigatório.'],
            Funcao: ['Função inválida.'],
            ValorContrato: ['O valor do contrato deve ser maior ou igual a zero.'],
          },
        }),
      ),
    );
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Prestador X');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O nome é obrigatório.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription('O nome é obrigatório.');
    expect(within(dialog).getByLabelText('Função')).toHaveAccessibleDescription('Função inválida.');
    expect(within(dialog).getByLabelText(VALOR)).toHaveAccessibleDescription(
      'O valor do contrato deve ser maior ou igual a zero.',
    );
    expect(screen.getByRole('dialog', { name: 'Adicionar prestador' })).toBeInTheDocument();
    expect(screen.queryByText('Prestador adicionado.')).not.toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('400 com chave desconhecida cai num aviso geral dentro do diálogo', async () => {
    await abrir();
    server.use(
      http.post(`${API}/obras/:obraId/prestadores`, () =>
        erroJson(400, {
          title: 'x',
          status: 400,
          errors: { '$.valorContrato': ['O valor informado não é um número.'] },
        }),
      ),
    );
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Prestador X');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O valor informado não é um número.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar prestador' })).toBeInTheDocument();
  });

  it('400 no PUT: mensagem no campo; corrigir e reenviar funciona', async () => {
    await abrir();
    let recusar = true;
    server.use(
      http.put(`${API}/obras/:obraId/prestadores/:id`, async ({ request }) => {
        if (recusar) return erroJson(400, { status: 400, errors: { Nome: ['O nome é inválido.'] } });
        return HttpResponse.json({ ...CARLOS, ...((await request.json()) as Partial<Prestador>) });
      }),
    );
    const u = user();
    const dialog = await abrirEdicao(u, CARLOS.nome);

    await salvar(u, dialog);
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription('O nome é inválido.'),
    );
    expect(within(dialog).getByLabelText('Nome')).toHaveFocus();

    recusar = false;
    await salvar(u, dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Prestador atualizado.')).toBeInTheDocument();
  });

  it('404 ao editar (removido por outra pessoa): mensagem no diálogo e a lista é recarregada sem o prestador', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirEdicao(u, MARCOS.nome);
    const antes = api.gets;
    api.definir([CARLOS, JOAO]);

    await salvar(u, dialog);

    expect(
      await within(dialog).findByText('Prestador não encontrado: ele pode ter sido removido. Feche e confira a lista.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar prestador' })).toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: `Editar ${MARCOS.nome}` })).not.toBeInTheDocument(),
    );
  });

  it('404 da obra ao criar: a mensagem da API aparece no diálogo, que continua aberto', async () => {
    await abrir();
    server.use(http.post(`${API}/obras/:obraId/prestadores`, () => erroJson(404)));
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Prestador X');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar prestador' })).toBeInTheDocument();
    expect(screen.queryByText('Prestador adicionado.')).not.toBeInTheDocument();
  });

  it('500 ao salvar: mensagem com o código do suporte dentro do diálogo, que continua aberto', async () => {
    await abrir();
    server.use(http.put(`${API}/obras/:obraId/prestadores/:id`, () => erro500('req-prest-put')));
    const u = user();
    const dialog = await abrirEdicao(u, CARLOS.nome);

    await salvar(u, dialog);

    expect(await within(dialog).findByText('Código para o suporte: req-prest-put')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar prestador' })).toBeInTheDocument();
    expect(screen.queryByText('Prestador atualizado.')).not.toBeInTheDocument();
  });

  it('403 ao salvar: aviso de permissão no diálogo', async () => {
    await abrir();
    server.use(http.post(`${API}/obras/:obraId/prestadores`, () => erroJson(403)));
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Prestador X');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar prestador' })).toBeInTheDocument();
  });
});
