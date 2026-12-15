import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Fornecedor } from '@/interfaces/fornecedores';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import {
  CIMENTO,
  erro500,
  erroJson,
  FORNECEDORES_TRES,
  fornecedoresApi,
  MADEIREIRA,
  PEDREIRA,
  ROTA,
} from '@/test/fornecedores';

const user = () => userEvent.setup();

async function abrir(lista: Fornecedor[] = FORNECEDORES_TRES) {
  const api = fornecedoresApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirNovo(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: 'Adicionar' }));
  return screen.findByRole('dialog', { name: 'Adicionar fornecedor' });
}

async function abrirEdicao(u: ReturnType<typeof user>, nome: string) {
  await u.click(screen.getByRole('button', { name: `Editar ${nome}` }));
  return screen.findByRole('dialog', { name: 'Editar fornecedor' });
}

const preencher = (dialog: HTMLElement, rotulo: string, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

const enviarNovo = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Adicionar fornecedor' }));

const cartaoAtivos = () => screen.getByText('Fornecedores ativos').nextElementSibling;

describe('Fornecedores - adicionar', () => {
  it('só o nome: POST com o corpo completo (vazios como null, ativo true), 201, fecha, avisa e lista o novo', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), '  Tintas Arco-Íris ');
    await enviarNovo(u, dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Fornecedor adicionado.')).toBeInTheDocument();
    expect(api.posts).toEqual([
      { nome: 'Tintas Arco-Íris', cnpjCpf: null, contato: null, categoria: null, ativo: true },
    ]);
    const tabela = screen.getByRole('table');
    await waitFor(() => expect(within(tabela).getByText('Tintas Arco-Íris')).toBeInTheDocument());
    await waitFor(() => expect(cartaoAtivos()).toHaveTextContent('3'));
  });

  it('todos os campos: o corpo leva os textos aparados e a situação Inativo vira ativo=false', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), 'Hidráulica Prado');
    await u.type(within(dialog).getByLabelText('CNPJ/CPF'), ' 45.678.912/0001-33 ');
    await u.type(within(dialog).getByLabelText('Contato'), ' (11) 3000-0004 ');
    await u.type(within(dialog).getByLabelText('Categoria'), ' Hidráulica ');
    await u.selectOptions(within(dialog).getByLabelText('Situação'), 'inativo');
    await enviarNovo(u, dialog);

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]).toEqual({
      nome: 'Hidráulica Prado',
      cnpjCpf: '45.678.912/0001-33',
      contato: '(11) 3000-0004',
      categoria: 'Hidráulica',
      ativo: false,
    });
    expect(await screen.findByText('Fornecedor adicionado.')).toBeInTheDocument();
    await waitFor(() => expect(within(linhaDe('Hidráulica Prado')).getByText('Inativo')).toBeInTheDocument());
    expect(cartaoAtivos()).toHaveTextContent('2');
  });

  it('o diálogo abre vazio, com situação Ativo, e a categoria sugere as já usadas', async () => {
    await abrir();
    const dialog = await abrirNovo(user());

    expect(within(dialog).getByLabelText('Nome')).toHaveValue('');
    expect(within(dialog).getByLabelText('CNPJ/CPF')).toHaveValue('');
    expect(within(dialog).getByLabelText('Situação')).toHaveValue('ativo');
    const sugestoes = Array.from(dialog.querySelectorAll('datalist option')).map((o) => o.getAttribute('value'));
    expect(sugestoes).toEqual(['Cimento', 'Madeira']);
  });
});

const linhaDe = (nome: string) => within(screen.getByRole('table')).getByText(nome).closest('tr') as HTMLElement;

describe('Fornecedores - validação local (nada é enviado)', () => {
  it('nome obrigatório', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('Informe o nome do fornecedor.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveAttribute('aria-invalid', 'true');

    preencher(dialog, 'Nome', '    ');
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('Informe o nome do fornecedor.')).toBeInTheDocument();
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

  it.each([
    ['10 dígitos', '1234567890'],
    ['12 dígitos', '123456789012'],
    ['13 dígitos com pontuação', '12.345.678/0001-9'],
    ['letras', '1234567890a'],
  ])('CNPJ/CPF com %s é recusado', async (_nome, valor) => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Fornecedor X');
    preencher(dialog, 'CNPJ/CPF', valor);
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('CNPJ/CPF')).toHaveAttribute('aria-invalid', 'true');
    expect(api.posts).toHaveLength(0);
  });

  it.each([
    ['CPF só dígitos', '11122233344'],
    ['CPF com pontuação', '111.222.333-44'],
    ['CNPJ só dígitos', '12345678000195'],
    ['CNPJ com pontuação', '12.345.678/0001-95'],
    ['CNPJ com espaços', '12 345 678 0001 95'],
  ])('CNPJ/CPF plausível (%s) é aceito e vai como foi digitado', async (_nome, valor) => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Fornecedor X');
    preencher(dialog, 'CNPJ/CPF', valor);
    await enviarNovo(u, dialog);

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.cnpjCpf).toBe(valor);
  });

  it('CNPJ/CPF com mais de 20 caracteres é recusado pelo tamanho', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Fornecedor X');
    preencher(dialog, 'CNPJ/CPF', '1'.repeat(21));
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('Aceita no máximo 20 caracteres.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('contato (150) e categoria (100): no limite passa, acima é recusado', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Fornecedor X');
    preencher(dialog, 'Contato', 'c'.repeat(151));
    preencher(dialog, 'Categoria', 'k'.repeat(101));
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('O contato aceita no máximo 150 caracteres.')).toBeInTheDocument();
    expect(within(dialog).getByText('A categoria aceita no máximo 100 caracteres.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Contato', 'c'.repeat(150));
    preencher(dialog, 'Categoria', 'k'.repeat(100));
    await enviarNovo(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
  });

  it('caracteres de controle (tabulação) em nome, contato e categoria são recusados', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Nome\tcom tab');
    preencher(dialog, 'Contato', 'contato\tcom tab');
    preencher(dialog, 'Categoria', 'categoria\tcom tab');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O nome contém caracteres inválidos.')).toBeInTheDocument();
    expect(within(dialog).getByText('O contato contém caracteres inválidos.')).toBeInTheDocument();
    expect(within(dialog).getByText('A categoria contém caracteres inválidos.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });
});

describe('Fornecedores - editar', () => {
  it('abre preenchido com o cadastro; PUT com TODOS os campos e o `ativo` do formulário; fecha e avisa', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, CIMENTO.nome);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue(CIMENTO.nome);
    expect(within(dialog).getByLabelText('CNPJ/CPF')).toHaveValue('12.345.678/0001-95');
    expect(within(dialog).getByLabelText('Contato')).toHaveValue('vendas@cimentoforte.example.com');
    expect(within(dialog).getByLabelText('Categoria')).toHaveValue('Cimento');
    expect(within(dialog).getByLabelText('Situação')).toHaveValue('ativo');

    preencher(dialog, 'Contato', 'novo@cimentoforte.example.com');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Fornecedor atualizado.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        id: CIMENTO.id,
        body: {
          nome: CIMENTO.nome,
          cnpjCpf: '12.345.678/0001-95',
          contato: 'novo@cimentoforte.example.com',
          categoria: 'Cimento',
          ativo: true,
        },
      },
    ]);
    await waitFor(() => expect(linhaDe(CIMENTO.nome)).toHaveTextContent('novo@cimentoforte.example.com'));
  });

  it('fornecedor com campos null abre com campos vazios; salvar sem mexer manda null (e `ativo` presente)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, PEDREIRA.nome);
    expect(within(dialog).getByLabelText('CNPJ/CPF')).toHaveValue('');
    expect(within(dialog).getByLabelText('Contato')).toHaveValue('');
    expect(within(dialog).getByLabelText('Categoria')).toHaveValue('');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({
      nome: PEDREIRA.nome,
      cnpjCpf: null,
      contato: null,
      categoria: null,
      ativo: true,
    });
  });

  it('esvaziar um campo preenchido manda null (substituição completa)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, CIMENTO.nome);
    preencher(dialog, 'CNPJ/CPF', '  ');
    preencher(dialog, 'Categoria', '');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toMatchObject({
      cnpjCpf: null,
      categoria: null,
      contato: 'vendas@cimentoforte.example.com',
    });
  });

  it('desativar pela Situação: PUT com ativo=false, selo vira Inativo e o cartão cai de 2 para 1', async () => {
    const api = await abrir();
    const u = user();
    await waitFor(() => expect(cartaoAtivos()).toHaveTextContent('2'));

    const dialog = await abrirEdicao(u, CIMENTO.nome);
    await u.selectOptions(within(dialog).getByLabelText('Situação'), 'inativo');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body.ativo).toBe(false);
    await waitFor(() => expect(linhaDe(CIMENTO.nome)).toHaveTextContent('Inativo'));
    await waitFor(() => expect(cartaoAtivos()).toHaveTextContent('1'));
  });

  it('reativar pela Situação: PUT com ativo=true e o cartão sobe de 2 para 3', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, MADEIREIRA.nome);
    expect(within(dialog).getByLabelText('Situação')).toHaveValue('inativo');
    await u.selectOptions(within(dialog).getByLabelText('Situação'), 'ativo');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body.ativo).toBe(true);
    await waitFor(() => expect(cartaoAtivos()).toHaveTextContent('3'));
  });

  it('cancelar não envia nada e descarta o que foi digitado (reabrir mostra o cadastro)', async () => {
    const api = await abrir();
    const u = user();

    let dialog = await abrirEdicao(u, CIMENTO.nome);
    preencher(dialog, 'Nome', 'Outro nome');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.puts).toHaveLength(0);

    dialog = await abrirEdicao(u, CIMENTO.nome);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue(CIMENTO.nome);
  });
});

describe('Fornecedores - erros da API dentro do diálogo', () => {
  it('400 por campo: cada mensagem vai ao seu campo (chaves PascalCase) e o diálogo continua aberto', async () => {
    const api = await abrir();
    server.use(
      http.post(`${API}/fornecedores`, () =>
        erroJson(400, {
          title: 'One or more validation errors occurred.',
          status: 400,
          errors: {
            Nome: ['O nome é obrigatório.'],
            CnpjCpf: ['Informe um CPF ou CNPJ válido.'],
            Contato: ['Contato inválido.'],
            Categoria: ['Categoria inválida.'],
          },
        }),
      ),
    );
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Fornecedor X');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O nome é obrigatório.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription('O nome é obrigatório.');
    expect(within(dialog).getByLabelText('CNPJ/CPF')).toHaveAccessibleDescription('Informe um CPF ou CNPJ válido.');
    expect(within(dialog).getByLabelText('Contato')).toHaveAccessibleDescription('Contato inválido.');
    expect(within(dialog).getByLabelText('Categoria')).toHaveAccessibleDescription('Categoria inválida.');
    expect(screen.getByRole('dialog', { name: 'Adicionar fornecedor' })).toBeInTheDocument();
    expect(screen.queryByText('Fornecedor adicionado.')).not.toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('409 no POST: a mensagem da API aparece no campo CNPJ/CPF e o diálogo continua aberto', async () => {
    await abrir();
    server.use(
      http.post(`${API}/fornecedores`, () => erroJson(409, { message: 'Já existe um fornecedor com este CNPJ/CPF.' })),
    );
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Fornecedor X');
    preencher(dialog, 'CNPJ/CPF', '12345678000195');
    await enviarNovo(u, dialog);

    await waitFor(() =>
      expect(within(dialog).getByLabelText('CNPJ/CPF')).toHaveAccessibleDescription(
        'Já existe um fornecedor com este CNPJ/CPF.',
      ),
    );
    expect(within(dialog).getByLabelText('CNPJ/CPF')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText('CNPJ/CPF')).toHaveFocus();
    expect(screen.getByRole('dialog', { name: 'Adicionar fornecedor' })).toBeInTheDocument();
  });

  it('409 no PUT: mesma mensagem no campo CNPJ/CPF; corrigir e reenviar funciona', async () => {
    await abrir();
    let conflito = true;
    server.use(
      http.put(`${API}/fornecedores/:id`, async ({ request }) => {
        if (conflito) return erroJson(409, { message: 'Já existe um fornecedor com este CNPJ/CPF.' });
        return HttpResponse.json({ ...CIMENTO, ...((await request.json()) as Partial<Fornecedor>) });
      }),
    );
    const u = user();
    const dialog = await abrirEdicao(u, CIMENTO.nome);

    preencher(dialog, 'CNPJ/CPF', '32.165.498/0001-77');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() =>
      expect(within(dialog).getByLabelText('CNPJ/CPF')).toHaveAccessibleDescription(
        'Já existe um fornecedor com este CNPJ/CPF.',
      ),
    );
    expect(screen.getByRole('dialog', { name: 'Editar fornecedor' })).toBeInTheDocument();

    conflito = false;
    preencher(dialog, 'CNPJ/CPF', '98.765.432/0001-10');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Fornecedor atualizado.')).toBeInTheDocument();
  });

  it('404 ao editar (removido por outra pessoa): mensagem no diálogo e a lista é recarregada sem o fornecedor', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirEdicao(u, MADEIREIRA.nome);
    const antes = api.gets;
    api.definir([CIMENTO, PEDREIRA]);

    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await within(dialog).findByText(
        'Fornecedor não encontrado: ele pode ter sido removido. Feche e confira a lista.',
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: `Editar ${MADEIREIRA.nome}` })).not.toBeInTheDocument(),
    );
  });

  it('500 ao salvar: mensagem com o código do suporte dentro do diálogo, que continua aberto', async () => {
    await abrir();
    server.use(http.put(`${API}/fornecedores/:id`, () => erro500('req-forn-put')));
    const u = user();
    const dialog = await abrirEdicao(u, CIMENTO.nome);

    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText('Código para o suporte: req-forn-put')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar fornecedor' })).toBeInTheDocument();
    expect(screen.queryByText('Fornecedor atualizado.')).not.toBeInTheDocument();
  });

  it('403 ao salvar: a mensagem da API aparece no diálogo', async () => {
    await abrir();
    server.use(http.post(`${API}/fornecedores`, () => erroJson(403, { message: 'Acesso negado.' })));
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Fornecedor X');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar fornecedor' })).toBeInTheDocument();
  });
});
