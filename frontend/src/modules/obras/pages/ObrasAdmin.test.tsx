import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Obra } from '@/interfaces/obra';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { AURORA, erro400, erro500, erroJson, HORIZONTE, obrasApi } from '@/test/obrasAdmin';

const user = () => userEvent.setup();

async function abrir(lista: Obra[] = [AURORA, HORIZONTE], role: 'Admin' | 'Master' = 'Admin') {
  const api = obrasApi(lista);
  server.use(...api.handlers);
  renderApp('/admin', role);
  await screen.findByRole('heading', { name: 'Residencial Aurora' });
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

describe('Obras admin - acesso', () => {
  it('cliente nao ve "Nova obra" nem "Editar" no hub', async () => {
    server.use(...obrasApi([AURORA]).handlers);
    renderApp('/cliente', 'Client');

    await screen.findByRole('heading', { name: 'Residencial Aurora' });
    expect(screen.queryByRole('button', { name: /Nova obra/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
  });

  it.each(['Admin', 'Master'] as const)('%s ve "Nova obra" e "Editar" em cada obra', async (role) => {
    await abrir([AURORA, HORIZONTE], role);

    expect(screen.getByRole('button', { name: 'Nova obra' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar Residencial Aurora' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar Edifício Horizonte' })).toBeInTheDocument();
  });
});

describe('Obras admin - criar', () => {
  it('so nome e valor: POST com o corpo completo (vazios como null), fecha, avisa e lista a nova obra', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    expect(within(dialog).queryByLabelText('Situação')).not.toBeInTheDocument();
    expect(within(dialog).getByText(/o Master faz o vínculo em Gestão de usuários/)).toBeInTheDocument();
    preencher(dialog, 'Nome', '  Casa Nova ');
    preencher(dialog, 'Valor contratado (R$)', '1.250.000,50');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Obra criada.')).toBeInTheDocument();
    expect(api.posts).toEqual([
      {
        nome: 'Casa Nova',
        endereco: null,
        valorContratado: 1250000.5,
        dataInicio: null,
        dataPrevisaoTermino: null,
        clienteNome: null,
      },
    ]);
    expect(await screen.findByRole('heading', { name: 'Casa Nova' })).toBeInTheDocument();
  });

  it('valida no cliente: nome vazio, valor zero e termino antes do inicio nao disparam POST', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Valor contratado (R$)', '0');
    preencher(dialog, 'Início', '2026-05-10');
    preencher(dialog, 'Previsão de término', '2026-05-09');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText('Informe o nome da obra.')).toBeInTheDocument();
    expect(within(dialog).getByText('O valor contratado deve ser maior que zero.')).toBeInTheDocument();
    expect(within(dialog).getByText('A previsão de término não pode ser anterior ao início.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('400 do servidor vai para o campo certo e o diálogo continua aberto', async () => {
    const api = await abrir();
    server.use(
      http.post(`${API}/obras`, () =>
        erro400({ Nome: ['O nome já está em uso.'], ValorContratado: ['Valor inválido.'] }),
      ),
    );
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText('O nome já está em uso.')).toBeInTheDocument();
    expect(within(dialog).getByText('Valor inválido.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog', { name: 'Nova obra' })).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('500 mostra o código de suporte e "Tentar novamente" envia de novo', async () => {
    const api = await abrir();
    let chamadas = 0;
    server.use(
      http.post(`${API}/obras`, async ({ request }) => {
        chamadas += 1;
        if (chamadas === 1) return erro500('req-obra-1');
        const body = (await request.json()) as never;
        api.posts.push(body);
        return erroJson(201, { id: 'x' });
      }),
    );
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText(/req-obra-1/)).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
  });

  it('Esc fecha o diálogo e devolve o foco ao botão "Nova obra"', async () => {
    await abrir();
    const u = user();

    await abrirNova(u);
    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Nova obra' })).toHaveFocus());
  });
});

describe('Obras admin - editar', () => {
  it('abre preenchido, envia PUT com status em snake_case e avisa "Obra atualizada."', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Residencial Aurora');
    expect(within(dialog).getByLabelText('Valor contratado (R$)')).toHaveValue('1500000,00');
    expect(within(dialog).getByLabelText('Início')).toHaveValue('2026-03-01');
    expect(within(dialog).getByLabelText('Situação')).toHaveValue('em_andamento');
    await u.selectOptions(within(dialog).getByLabelText('Situação'), 'pausada');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Obra atualizada.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        id: AURORA.id,
        body: {
          nome: 'Residencial Aurora',
          endereco: 'Rua das Flores, 100',
          valorContratado: 1500000,
          dataInicio: '2026-03-01',
          dataPrevisaoTermino: '2026-12-15',
          clienteNome: null,
          status: 'pausada',
        },
      },
    ]);
    expect(await screen.findByText('Pausada')).toBeInTheDocument();
  });

  it('avisa quando o novo valor e menor que o atual, sem bloquear o envio', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u);
    expect(within(dialog).queryByText(/Reduzir o valor contratado/)).not.toBeInTheDocument();
    preencher(dialog, 'Valor contratado (R$)', '1.000.000,00');
    expect(
      await within(dialog).findByText(/Reduzir o valor contratado muda os percentuais e saldos/),
    ).toBeInTheDocument();

    preencher(dialog, 'Valor contratado (R$)', '1.600.000,00');
    await waitFor(() => expect(within(dialog).queryByText(/Reduzir o valor contratado/)).not.toBeInTheDocument());

    preencher(dialog, 'Valor contratado (R$)', '1.000.000,00');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body.valorContratado).toBe(1000000);
  });

  it('404 (obra removida) mostra mensagem clara dentro do diálogo', async () => {
    await abrir();
    server.use(http.put(`${API}/obras/:id`, () => erroJson(404)));
    const u = user();

    const dialog = await abrirEdicao(u);
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText(/Obra não encontrada/)).toBeInTheDocument();
  });

  it('403 mostra a mensagem de permissão dentro do diálogo', async () => {
    await abrir();
    server.use(http.put(`${API}/obras/:id`, () => erroJson(403)));
    const u = user();

    const dialog = await abrirEdicao(u);
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText(/permissão/i)).toBeInTheDocument();
  });
});
