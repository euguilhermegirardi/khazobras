import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Obra } from '@/interfaces/obra';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { AURORA, erro400, HORIZONTE, obra, obrasApi } from '@/test/obrasAdmin';

const ROTULO = 'Cliente (nome do contratante)';
const user = () => userEvent.setup();

async function abrir(lista: Obra[] = [AURORA, HORIZONTE]) {
  const api = obrasApi(lista);
  server.use(...api.handlers);
  renderApp('/admin', 'Admin');
  await screen.findByRole('heading', { name: lista[0]?.nome ?? 'Meus projetos' });
  return api;
}

const preencher = (dialog: HTMLElement, rotulo: string, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

async function abrirNova(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: 'Nova obra' }));
  return screen.findByRole('dialog', { name: 'Nova obra' });
}

async function abrirEdicao(u: ReturnType<typeof user>, nome = 'Residencial Aurora') {
  await u.click(screen.getByRole('button', { name: `Editar ${nome}` }));
  return screen.findByRole('dialog', { name: 'Editar obra' });
}

const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
const cardDe = (nome: string) => screen.getByRole('heading', { name: nome }).closest('li') as HTMLElement;

describe('Obras admin - campo Cliente: formulário', () => {
  it('o campo é opcional, tem a ajuda nova e limita a 150 caracteres', async () => {
    await abrir();
    const dialog = await abrirNova(user());

    const campo = within(dialog).getByLabelText(ROTULO);
    expect(campo).toHaveAttribute('maxlength', '150');
    expect(campo).not.toHaveAttribute('aria-required');
    expect(
      within(dialog).getByText(
        'Só informativo. Para dar acesso à obra a um cliente, o Master faz o vínculo em Gestão de usuários.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/vincule-o à obra/)).not.toBeInTheDocument();
  });

  it('cria sem cliente: o POST leva clienteNome null e o card não mostra "Cliente:"', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    await semDialogo();
    expect(api.posts[0]?.clienteNome).toBeNull();
    await screen.findByRole('heading', { name: 'Casa Nova' });
    expect(within(cardDe('Casa Nova')).queryByText(/Cliente:/)).toBeNull();
  });

  it('cria com cliente: aparado no POST e o card novo mostra "Cliente: ..."', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, ROTULO, '   Maria Souza  ');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    await semDialogo();
    expect(api.posts[0]?.clienteNome).toBe('Maria Souza');
    await screen.findByRole('heading', { name: 'Casa Nova' });
    expect(within(cardDe('Casa Nova')).getByText('Cliente: Maria Souza')).toBeInTheDocument();
  });

  it('150 caracteres passam; 151 são recusados com mensagem no campo e sem POST', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    preencher(dialog, ROTULO, 'c'.repeat(151));
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText('O nome do cliente aceita no máximo 150 caracteres.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(ROTULO)).toHaveAttribute('aria-invalid', 'true');
    expect(api.posts).toHaveLength(0);

    preencher(dialog, ROTULO, `  ${'c'.repeat(150)}  `);
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.clienteNome).toBe('c'.repeat(150));
  });

  it('caractere de direção do texto (U+202E) é recusado no campo, sem POST', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    preencher(dialog, ROTULO, 'Maria\u202ESouza');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText('O nome do cliente contém caracteres inválidos.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('400 do servidor em ClienteNome aparece no campo, com foco, e o diálogo continua aberto', async () => {
    await abrir();
    server.use(http.post(`${API}/obras`, () => erro400({ ClienteNome: ['O nome do cliente é inválido.'] })));
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    preencher(dialog, ROTULO, 'Maria Souza');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText('O nome do cliente é inválido.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(ROTULO)).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(within(dialog).getByLabelText(ROTULO)).toHaveFocus());
    expect(screen.getByRole('dialog', { name: 'Nova obra' })).toBeInTheDocument();
  });

  it('editar: abre com o cliente atual (null = vazio), troca o valor e o card acompanha', async () => {
    const api = await abrir();
    const u = user();

    let dialog = await abrirEdicao(u);
    expect(within(dialog).getByLabelText(ROTULO)).toHaveValue('');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();

    dialog = await abrirEdicao(u, 'Edifício Horizonte');
    expect(within(dialog).getByLabelText(ROTULO)).toHaveValue('Maria Souza');
    preencher(dialog, ROTULO, ' João Lima ');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await semDialogo();
    expect(api.puts[0]?.body.clienteNome).toBe('João Lima');
    expect(await within(cardDe('Edifício Horizonte')).findByText('Cliente: João Lima')).toBeInTheDocument();
  });

  it('editar e limpar o campo: o PUT leva null explícito e a linha "Cliente:" some do card', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, 'Edifício Horizonte');
    preencher(dialog, ROTULO, '   ');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await semDialogo();
    expect(api.puts).toHaveLength(1);
    expect(api.puts[0]?.body).toHaveProperty('clienteNome', null);
    await waitFor(() => expect(within(cardDe('Edifício Horizonte')).queryByText(/Cliente:/)).toBeNull());
  });
});

describe('Obras admin - campo Cliente: card do hub', () => {
  it('mostra "Cliente: nome" só nas obras que têm cliente', async () => {
    await abrir();

    expect(within(cardDe('Edifício Horizonte')).getByText('Cliente: Maria Souza')).toBeInTheDocument();
    expect(within(cardDe('Residencial Aurora')).queryByText(/Cliente:/)).toBeNull();
  });

  it('150 caracteres sem espaços: a linha trunca (classe truncate) e o nome inteiro fica no title', async () => {
    const longo = 'W'.repeat(150);
    await abrir([obra({ clienteNome: longo })]);

    const linha = screen.getByText(`Cliente: ${longo}`);
    expect(linha).toHaveClass('truncate');
    expect(linha).toHaveAttribute('title', longo);
  });

  it('o nome vira texto, nunca HTML', async () => {
    await abrir([obra({ clienteNome: '<img src=x onerror=alert(1)>' })]);

    expect(screen.getByText('Cliente: <img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });
});

describe('Hub do cliente - campo Cliente', () => {
  it('vê o cliente da própria obra e continua sem "Nova obra" nem "Editar"', async () => {
    server.use(
      http.get(`${API}/obras`, () =>
        HttpResponse.json({ totalItems: 1, pageIndex: 0, pageSize: 50, items: [HORIZONTE] }),
      ),
    );
    renderApp('/cliente', 'Client');

    expect(await screen.findByText('Cliente: Maria Souza')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova obra' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Editar/ })).not.toBeInTheDocument();
  });
});
