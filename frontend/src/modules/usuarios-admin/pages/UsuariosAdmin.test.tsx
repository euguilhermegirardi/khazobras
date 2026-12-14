import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { ADMIN, CLIENTE, listaApi, listaComErro, MASTER, QUATRO, ROTA, usuario } from '@/test/usuariosAdmin';

const user = () => userEvent.setup();

const SENHA = 'Segredo123';
const NOVO = usuario({
  id: '10000000-0000-0000-0000-0000000000aa',
  name: 'Maria Silva',
  email: 'maria@example.com',
  role: 'Admin',
  createdAt: '2026-10-12T15:00:00Z',
});

const abrirNovo = async () => {
  const u = user();
  await u.click(await screen.findByRole('button', { name: 'Novo usuário' }));
  const dialog = await screen.findByRole('dialog', { name: 'Novo usuário' });
  return { u, dialog };
};

const preencher = async (u: ReturnType<typeof user>, dialog: HTMLElement, senha = SENHA) => {
  await u.type(within(dialog).getByLabelText('Nome'), '  Maria Silva ');
  await u.type(within(dialog).getByLabelText('E-mail'), ' maria@example.com ');
  await u.type(within(dialog).getByLabelText('Senha'), senha);
  await u.selectOptions(within(dialog).getByLabelText('Perfil'), 'admin');
};

describe('Gestão de usuários - lista (quatro estados)', () => {
  it('carregando: mostra o status e depois a tabela', async () => {
    let liberar!: () => void;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/users`, async () => {
        await portao;
        return HttpResponse.json(QUATRO);
      }),
    );
    renderApp(ROTA, 'Master');

    expect(await screen.findByRole('status')).toHaveTextContent('Carregando usuários');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    liberar();
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('sucesso: nome, e-mail, perfil, situação e data de criação, na ordem do servidor', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');

    const tabela = await screen.findByRole('table');
    const linhas = within(tabela).getAllByRole('row');
    expect(linhas).toHaveLength(5);
    expect(within(linhas[0] as HTMLElement).getAllByRole('columnheader')).toHaveLength(6);

    const [l1, l2, l3, l4] = [1, 2, 3, 4].map((i) => linhas[i] as HTMLElement);
    expect(l1).toHaveTextContent('Marcos Master');
    expect(l1).toHaveTextContent('marcos@example.com');
    expect(l1).toHaveTextContent('Master');
    expect(l1).toHaveTextContent('Ativo');
    expect(l1).toHaveTextContent('01/09/2026');
    expect(l2).toHaveTextContent('Alice Admin');
    expect(l2).toHaveTextContent('Administrador');
    expect(l2).toHaveTextContent('15/09/2026');
    expect(l3).toHaveTextContent('Ana Cliente');
    expect(l3).toHaveTextContent('Cliente');
    expect(l3).toHaveTextContent('01/10/2026');
    expect(l4).toHaveTextContent('Ivo Inativo');
    expect(l4).toHaveTextContent('Inativo');
    expect(l4).toHaveTextContent('05/10/2026');
  });

  it('mostra perfil e situação em português, nunca o valor interno nem o id', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');

    const tabela = await screen.findByRole('table');
    expect(within(tabela).queryByText(/^(Admin|Client|true|false)$/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/10000000-0000-0000/);
    expect(document.body.textContent?.toLowerCase()).not.toMatch(/hash|isactive|createdat/);
  });

  it('vazio: mensagem e o botão "Novo usuário" continua disponível', async () => {
    server.use(listaApi([]).handler);
    renderApp(ROTA, 'Master');

    expect(await screen.findByText('Nenhum usuário cadastrado')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novo usuário' })).toBeInTheDocument();
  });

  it('erro 500: mostra mensagem e o código de suporte; "Tentar novamente" recarrega', async () => {
    server.use(listaComErro());
    renderApp(ROTA, 'Master');

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Erro interno.');
    expect(alerta).toHaveTextContent('Código para o suporte: req-users-500');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    server.use(listaApi(QUATRO).handler);
    await user().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('falha de rede: mensagem de conexão e "Tentar novamente"', async () => {
    server.use(http.get(`${API}/users`, () => HttpResponse.error()));
    renderApp(ROTA, 'Master');

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível conectar ao servidor.');
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});

describe('Gestão de usuários - segurança no front', () => {
  it('nome e e-mail vindos do servidor são texto, nunca HTML', async () => {
    const xss = usuario({
      name: '<img src=x onerror="alert(1)">Fulano',
      email: '<b>x</b>@example.com',
    });
    server.use(listaApi([xss]).handler);
    const { container } = renderApp(ROTA, 'Master');

    const tabela = await screen.findByRole('table');
    expect(within(tabela).getByText('<img src=x onerror="alert(1)">Fulano')).toBeInTheDocument();
    expect(within(tabela).getByText('<b>x</b>@example.com')).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('main b')).toBeNull();
  });
});

describe('Gestão de usuários - criar usuário', () => {
  it('o diálogo tem os 4 campos, a senha é type=password e o perfil começa em Cliente', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');
    const { dialog } = await abrirNovo();

    expect(within(dialog).getByLabelText('Nome')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('E-mail')).toHaveAttribute('type', 'email');
    expect(within(dialog).getByLabelText('Senha')).toHaveAttribute('type', 'password');
    expect(within(dialog).getByLabelText('Perfil')).toHaveValue('client');
    expect(
      within(dialog)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Cliente', 'Administrador', 'Master']);
  });

  it('enviar vazio mostra o erro de cada campo e não chama o servidor', async () => {
    const posts: unknown[] = [];
    server.use(
      listaApi(QUATRO).handler,
      http.post(`${API}/users`, async ({ request }) => {
        posts.push(await request.json());
        return HttpResponse.json(NOVO, { status: 201 });
      }),
    );
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();

    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    expect(await within(dialog).findByText('Informe o nome.')).toBeInTheDocument();
    expect(within(dialog).getByText('Informe o e-mail.')).toBeInTheDocument();
    expect(within(dialog).getByText('Informe a senha.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toBeInvalid();
    expect(posts).toHaveLength(0);
  });

  it('e-mail sem domínio é recusado', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();

    await u.type(within(dialog).getByLabelText('Nome'), 'Maria');
    await u.type(within(dialog).getByLabelText('E-mail'), 'sem-arroba');
    await u.type(within(dialog).getByLabelText('Senha'), SENHA);
    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    expect(await within(dialog).findByText('E-mail inválido.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('E-mail')).toHaveAccessibleDescription('E-mail inválido.');
  });

  it.each([
    ['curta', 'Ab1', ['no mínimo 8 caracteres']],
    ['sem maiúscula', 'segredo123', ['letra maiúscula']],
    ['sem minúscula', 'SEGREDO123', ['letra minúscula']],
    ['sem número', 'SegredoAbc', ['um número']],
  ])('senha %s é recusada com a regra que falta', async (_nome, senha, trechos) => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();

    await u.type(within(dialog).getByLabelText('Nome'), 'Maria');
    await u.type(within(dialog).getByLabelText('E-mail'), 'maria@example.com');
    await u.type(within(dialog).getByLabelText('Senha'), senha);
    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    await waitFor(() => expect(within(dialog).getByLabelText('Senha')).toBeInvalid());
    for (const trecho of trechos) {
      expect(within(dialog).getByLabelText('Senha')).toHaveAccessibleDescription(expect.stringContaining(trecho));
    }
  });

  it('nome acima de 150 e e-mail acima de 255 caracteres são recusados (mesmo limite do backend)', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();

    fireEvent.change(within(dialog).getByLabelText('Nome'), { target: { value: 'N'.repeat(151) } });
    fireEvent.change(within(dialog).getByLabelText('E-mail'), { target: { value: `${'e'.repeat(250)}@x.com` } });
    fireEvent.change(within(dialog).getByLabelText('Senha'), { target: { value: SENHA } });
    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    expect(await within(dialog).findByText('O nome aceita no máximo 150 caracteres.')).toBeInTheDocument();
    expect(within(dialog).getByText('O e-mail aceita no máximo 255 caracteres.')).toBeInTheDocument();
  });

  it('envio feliz: corpo exato (aparado, perfil em minúsculas), 201 fecha o diálogo e a lista mostra o novo', async () => {
    const lista = listaApi(QUATRO);
    const posts: { auth: string | null; body: unknown }[] = [];
    server.use(
      lista.handler,
      http.post(`${API}/users`, async ({ request }) => {
        posts.push({ auth: request.headers.get('Authorization'), body: await request.json() });
        lista.definir([...QUATRO, NOVO]);
        return HttpResponse.json(NOVO, { status: 201 });
      }),
    );
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();
    await preencher(u, dialog);
    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(posts).toHaveLength(1);
    expect(posts[0]?.auth).toBe('Bearer token-falso-de-teste');
    expect(posts[0]?.body).toEqual({
      name: 'Maria Silva',
      email: 'maria@example.com',
      password: SENHA,
      role: 'admin',
    });
    expect(await screen.findByText('Usuário criado.')).toBeInTheDocument();
    const tabela = await screen.findByRole('table');
    expect(await within(tabela).findByText('maria@example.com')).toBeInTheDocument();
    expect(within(tabela).getAllByRole('row')).toHaveLength(6);
    // A senha nunca aparece na página depois do envio.
    expect(document.body.textContent).not.toContain(SENHA);
  });

  it('409: e-mail repetido vira erro no campo e-mail, com texto fixo; o diálogo e o que foi digitado ficam', async () => {
    server.use(
      listaApi(QUATRO).handler,
      http.post(`${API}/users`, () =>
        HttpResponse.json({ message: 'Ja existe um usuario com esse e-mail.' }, { status: 409 }),
      ),
    );
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();
    await preencher(u, dialog);
    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    const email = within(dialog).getByLabelText('E-mail');
    await waitFor(() => expect(email).toHaveAccessibleDescription('Já existe um usuário com esse e-mail.'));
    expect(email).toBeInvalid();
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('  Maria Silva ');
    expect(within(dialog).getByLabelText('Perfil')).toHaveValue('admin');
    expect(within(dialog).getByRole('button', { name: 'Criar usuário' })).toBeEnabled();
    expect(screen.queryByText('Usuário criado.')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain(SENHA);
  });

  it('400: erros por campo do backend aparecem em cada campo; chave desconhecida cai em alerta geral', async () => {
    server.use(
      listaApi(QUATRO).handler,
      http.post(`${API}/users`, () =>
        HttpResponse.json(
          {
            title: 'One or more validation errors occurred.',
            status: 400,
            errors: {
              Email: ['E-mail invalido.'],
              Password: ['Senha deve ter no minimo 8 caracteres.'],
              Name: ['O nome deve ser informado.'],
              Role: ['Role deve ser master, admin ou client.'],
              Outro: ['Algo mais não bateu.'],
            },
          },
          { status: 400 },
        ),
      ),
    );
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();
    await preencher(u, dialog);
    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    await waitFor(() =>
      expect(within(dialog).getByLabelText('E-mail')).toHaveAccessibleDescription('E-mail invalido.'),
    );
    expect(within(dialog).getByLabelText('Senha')).toHaveAccessibleDescription(
      'Senha deve ter no minimo 8 caracteres.',
    );
    expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription('O nome deve ser informado.');
    expect(within(dialog).getByLabelText('Perfil')).toHaveAccessibleDescription(
      'Role deve ser master, admin ou client.',
    );
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Algo mais não bateu.');
    expect(document.body.textContent).not.toContain(SENHA);
  });

  it('500: mostra a mensagem com o código de suporte, mantém nome e e-mail e nunca a senha na página', async () => {
    server.use(
      listaApi(QUATRO).handler,
      http.post(`${API}/users`, () =>
        HttpResponse.json({ requestId: 'req-criar-500', message: 'Erro interno do servidor.' }, { status: 500 }),
      ),
    );
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();
    await preencher(u, dialog);
    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    const alerta = await within(dialog).findByRole('alert');
    expect(alerta).toHaveTextContent('Erro interno do servidor.');
    expect(alerta).toHaveTextContent('Código para o suporte: req-criar-500');
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('  Maria Silva ');
    expect(within(dialog).getByLabelText('E-mail')).toHaveValue('maria@example.com');
    expect(within(dialog).getByLabelText('Senha')).toHaveAttribute('type', 'password');
    expect(document.body.textContent).not.toContain(SENHA);
    expect(within(dialog).getByRole('button', { name: 'Criar usuário' })).toBeEnabled();
  });

  it('falha de rede: mensagem de conexão e o formulário continua preenchido', async () => {
    server.use(
      listaApi(QUATRO).handler,
      http.post(`${API}/users`, () => HttpResponse.error()),
    );
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();
    await preencher(u, dialog);
    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Não foi possível conectar ao servidor.');
    expect(within(dialog).getByLabelText('E-mail')).toHaveValue('maria@example.com');
    expect(document.body.textContent).not.toContain(SENHA);
  });

  it('duplo clique em "Criar usuário" envia uma única vez', async () => {
    let liberar!: () => void;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    let posts = 0;
    server.use(
      listaApi(QUATRO).handler,
      http.post(`${API}/users`, async () => {
        posts += 1;
        await portao;
        return HttpResponse.json(NOVO, { status: 201 });
      }),
    );
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();
    await preencher(u, dialog);

    const botao = within(dialog).getByRole('button', { name: 'Criar usuário' });
    await u.dblClick(botao);

    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Criando…' })).toBeDisabled());
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    liberar();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(posts).toBe(1);
  });

  it('"Cancelar" descarta o formulário: ao reabrir, nada do que foi digitado (nem a senha) volta', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');
    const { u, dialog } = await abrirNovo();
    await preencher(u, dialog);

    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await u.click(screen.getByRole('button', { name: 'Novo usuário' }));
    const novo = await screen.findByRole('dialog', { name: 'Novo usuário' });
    expect(within(novo).getByLabelText('Nome')).toHaveValue('');
    expect(within(novo).getByLabelText('E-mail')).toHaveValue('');
    expect(within(novo).getByLabelText('Senha')).toHaveValue('');
    expect(within(novo).getByLabelText('Perfil')).toHaveValue('client');
  });
});

describe('Gestão de usuários - teclado', () => {
  it('Esc fecha "Novo usuário" e o foco volta ao botão que abriu', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');
    const { u } = await abrirNovo();

    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Novo usuário' })).toHaveFocus());
  });

  it('o botão "Novo usuário" é alcançável pelo teclado (Enter abre o diálogo)', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');
    const botao = await screen.findByRole('button', { name: 'Novo usuário' });

    botao.focus();
    await user().keyboard('{Enter}');

    expect(await screen.findByRole('dialog', { name: 'Novo usuário' })).toBeInTheDocument();
  });
});

describe('Gestão de usuários - dados do contrato', () => {
  it('os usuários de teste seguem o contrato real (id, name, email, role PascalCase, isActive, createdAt)', () => {
    for (const u of [MASTER, ADMIN, CLIENTE]) {
      expect(Object.keys(u).sort()).toEqual(['createdAt', 'email', 'id', 'isActive', 'name', 'role']);
      expect(['Master', 'Admin', 'Client']).toContain(u.role);
    }
  });
});
