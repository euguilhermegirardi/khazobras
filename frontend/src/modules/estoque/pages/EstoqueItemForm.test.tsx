import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { EstoqueItem } from '@/interfaces/estoque';
import { AREIA, CIMENTO, erro500, erroJson, estoqueApi, ITENS_TRES, OBRA_ID, ROTA } from '@/test/estoque';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir(lista: EstoqueItem[] = ITENS_TRES) {
  const api = estoqueApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirNovo(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: 'Adicionar item' }));
  return screen.findByRole('dialog', { name: 'Adicionar item' });
}

async function abrirEdicao(u: ReturnType<typeof user>, nome: string) {
  await u.click(screen.getByRole('button', { name: `Editar ${nome}` }));
  return screen.findByRole('dialog', { name: 'Editar item' });
}

const preencher = (dialog: HTMLElement, rotulo: string, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

const enviarNovo = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Adicionar item' }));

const salvar = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

describe('Estoque - adicionar item', () => {
  it('POST só com nome e unidade (aparados, sem saldo), 201, fecha, avisa e lista o novo com saldo 0', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Nome'), '  Pedra britada ');
    await u.type(within(dialog).getByLabelText('Unidade'), ' m³ ');
    await enviarNovo(u, dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Item adicionado. Registre uma entrada para lançar o saldo.')).toBeInTheDocument();
    expect(api.posts).toEqual([{ nome: 'Pedra britada', unidade: 'm³' }]);
    expect(Object.keys(api.posts[0] ?? {})).not.toContain('quantidadeInicial');
    expect(Object.keys(api.posts[0] ?? {})).not.toContain('quantidadeAtual');
    expect(api.caminhos.some((c) => c.startsWith(`/obras/${OBRA_ID}/estoque/itens`))).toBe(true);
    await waitFor(() => {
      const linha = within(screen.getByRole('table')).getByText('Pedra britada').closest('tr') as HTMLElement;
      expect(within(linha).getAllByRole('cell')[2]).toHaveTextContent(/^0$/);
    });
  });

  it('o diálogo abre vazio, sem campo de quantidade inicial, com o aviso de saldo 0 e sugestões de unidade', async () => {
    await abrir();
    const dialog = await abrirNovo(user());

    expect(within(dialog).getByLabelText('Nome')).toHaveValue('');
    expect(within(dialog).getByLabelText('Unidade')).toHaveValue('');
    expect(within(dialog).queryByLabelText(/quantidade|saldo/i)).not.toBeInTheDocument();
    expect(dialog).toHaveTextContent('O saldo do item começa em 0');
    const lista = within(dialog).getByLabelText('Unidade').getAttribute('list');
    const opcoes = Array.from(document.querySelectorAll(`datalist#${lista} option`)).map((o) =>
      o.getAttribute('value'),
    );
    expect(opcoes).toEqual(expect.arrayContaining(['un', 'kg', 'm', 'm²', 'm³', 'saco', 'lata', 'barra', 'caixa']));
  });
});

describe('Estoque - validação local do item (nada é enviado)', () => {
  it('nome e unidade obrigatórios (vazios ou só espaços)', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('Informe o nome do item.')).toBeInTheDocument();
    expect(within(dialog).getByText(/Informe a unidade/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText('Unidade')).toHaveAttribute('aria-invalid', 'true');

    preencher(dialog, 'Nome', '    ');
    preencher(dialog, 'Unidade', '   ');
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('Informe o nome do item.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('nome: 150 caracteres passam; 151 são recusados', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Unidade', 'un');
    preencher(dialog, 'Nome', 'a'.repeat(151));
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('O nome aceita no máximo 150 caracteres.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Nome', 'a'.repeat(150));
    await enviarNovo(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(String(api.posts[0]?.nome)).toHaveLength(150);
  });

  it('unidade: 20 caracteres passam; 21 são recusados', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Item X');
    preencher(dialog, 'Unidade', 'u'.repeat(21));
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('A unidade aceita no máximo 20 caracteres.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Unidade', 'u'.repeat(20));
    await enviarNovo(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(String(api.posts[0]?.unidade)).toHaveLength(20);
  });

  it('os campos limitam a digitação (maxlength 150 e 20)', async () => {
    await abrir();
    const dialog = await abrirNovo(user());

    expect(within(dialog).getByLabelText('Nome')).toHaveAttribute('maxlength', '150');
    expect(within(dialog).getByLabelText('Unidade')).toHaveAttribute('maxlength', '20');
  });

  it('caracteres de controle (tabulação) em nome e unidade são recusados', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Nome\tcom tab');
    preencher(dialog, 'Unidade', 'un\tx');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O nome contém caracteres inválidos.')).toBeInTheDocument();
    expect(within(dialog).getByText('A unidade contém caracteres inválidos.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });
});

describe('Estoque - editar item', () => {
  it('abre preenchido; PUT só com nome e unidade (sem saldo); fecha, avisa e a linha muda sem mexer no saldo', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, CIMENTO.nome);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue(CIMENTO.nome);
    expect(within(dialog).getByLabelText('Unidade')).toHaveValue('saco');
    expect(within(dialog).queryByLabelText(/quantidade|saldo/i)).not.toBeInTheDocument();

    preencher(dialog, 'Nome', 'Cimento CP-III');
    preencher(dialog, 'Unidade', 'kg');
    await salvar(u, dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Item atualizado.')).toBeInTheDocument();
    expect(api.puts).toEqual([{ id: CIMENTO.id, body: { nome: 'Cimento CP-III', unidade: 'kg' } }]);
    await waitFor(() => {
      const linha = within(screen.getByRole('table')).getByText('Cimento CP-III').closest('tr') as HTMLElement;
      expect(linha).toHaveTextContent('kg');
      expect(within(linha).getAllByRole('cell')[2]).toHaveTextContent(/^120$/);
    });
  });

  it('cancelar não envia nada e descarta o que foi digitado', async () => {
    const api = await abrir();
    const u = user();

    let dialog = await abrirEdicao(u, AREIA.nome);
    preencher(dialog, 'Nome', 'Outro nome');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.puts).toHaveLength(0);

    dialog = await abrirEdicao(u, AREIA.nome);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue(AREIA.nome);
  });
});

describe('Estoque - erros da API dentro do diálogo do item', () => {
  it('400 por campo (chaves PascalCase): cada mensagem no seu campo e o diálogo continua aberto', async () => {
    const api = await abrir();
    server.use(
      http.post(`${API}/obras/:obraId/estoque/itens`, () =>
        erroJson(400, {
          title: 'One or more validation errors occurred.',
          status: 400,
          errors: { Nome: ['O nome é obrigatório.'], Unidade: ['A unidade é inválida.'] },
        }),
      ),
    );
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Item X');
    preencher(dialog, 'Unidade', 'un');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O nome é obrigatório.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription('O nome é obrigatório.');
    expect(within(dialog).getByLabelText('Unidade')).toHaveAccessibleDescription(/A unidade é inválida\./);
    expect(screen.getByRole('dialog', { name: 'Adicionar item' })).toBeInTheDocument();
    expect(screen.queryByText(/Item adicionado/)).not.toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('400 no PUT: mensagem no campo; corrigir e reenviar funciona', async () => {
    await abrir();
    let recusar = true;
    server.use(
      http.put(`${API}/obras/:obraId/estoque/itens/:id`, async ({ request }) => {
        if (recusar) return erroJson(400, { status: 400, errors: { Nome: ['O nome é inválido.'] } });
        return HttpResponse.json({ ...CIMENTO, ...((await request.json()) as Partial<EstoqueItem>) });
      }),
    );
    const u = user();
    const dialog = await abrirEdicao(u, CIMENTO.nome);

    await salvar(u, dialog);
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription('O nome é inválido.'),
    );
    expect(within(dialog).getByLabelText('Nome')).toHaveFocus();

    recusar = false;
    await salvar(u, dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Item atualizado.')).toBeInTheDocument();
  });

  it('404 ao editar (removido por outra pessoa): mensagem no diálogo e a lista é recarregada sem o item', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirEdicao(u, AREIA.nome);
    const antes = api.gets;
    api.definir([CIMENTO]);

    await salvar(u, dialog);

    expect(
      await within(dialog).findByText('Item não encontrado: ele pode ter sido removido. Feche e confira a lista.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar item' })).toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() => expect(screen.queryByRole('button', { name: `Editar ${AREIA.nome}` })).not.toBeInTheDocument());
  });

  it('500 ao salvar: código do suporte dentro do diálogo, que continua aberto', async () => {
    await abrir();
    server.use(http.put(`${API}/obras/:obraId/estoque/itens/:id`, () => erro500('req-estoque-put')));
    const u = user();
    const dialog = await abrirEdicao(u, CIMENTO.nome);

    await salvar(u, dialog);

    expect(await within(dialog).findByText('Código para o suporte: req-estoque-put')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar item' })).toBeInTheDocument();
    expect(screen.queryByText('Item atualizado.')).not.toBeInTheDocument();
  });

  it('403 ao criar: aviso de permissão no diálogo', async () => {
    await abrir();
    server.use(http.post(`${API}/obras/:obraId/estoque/itens`, () => erroJson(403)));
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Item X');
    preencher(dialog, 'Unidade', 'un');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar item' })).toBeInTheDocument();
  });

  it('404 da obra ao criar: o aviso aparece no diálogo, que continua aberto', async () => {
    await abrir();
    server.use(http.post(`${API}/obras/:obraId/estoque/itens`, () => erroJson(404)));
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Nome', 'Item X');
    preencher(dialog, 'Unidade', 'un');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar item' })).toBeInTheDocument();
  });
});
