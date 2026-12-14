import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Dados sintéticos; contrato de backend/docs/API.md.
const API = 'http://localhost:5285';
const ID_MASTER = '10000000-0000-0000-0000-000000000001';
const ID_ADMIN = '10000000-0000-0000-0000-000000000002';
const ID_CLIENTE = '10000000-0000-0000-0000-000000000003';
const OBRA_A = '20000000-0000-0000-0000-00000000000a';
const OBRA_B = '20000000-0000-0000-0000-00000000000b';
const SENHA = 'Segredo123';

interface Usuario {
  id: string;
  name: string;
  email: string;
  role: 'Master' | 'Admin' | 'Client';
  isActive: boolean;
  createdAt: string;
}

const OBRAS = [
  { id: OBRA_A, nome: 'Residencial Aurora' },
  { id: OBRA_B, nome: 'Edifício Boa Vista' },
];

async function entrarComo(page: Page, role: 'Admin' | 'Master' | 'Client') {
  await page.addInitScript((papel) => {
    sessionStorage.setItem(
      'khazobras.session',
      JSON.stringify({
        token: 'token-sintetico', // trellis:allow-secret (fixture sintético)
        expiresAt: new Date(Date.now() + 3600e3).toISOString(),
        userId: '00000000-0000-0000-0000-000000000001',
        name: `Usuário ${papel}`,
        email: `${papel.toLowerCase()}@example.com`,
        role: papel,
      }),
    );
  }, role);
}

interface Chamadas {
  listas: number;
  postsUsuario: { auth: string; body: Record<string, unknown> }[];
  patches: { id: string; body: Record<string, unknown> }[];
  vinculos: string[];
  desvinculos: string[];
}

/** API em memória: lista, criação, ativo e vínculo refletem o que foi feito. */
async function mockApi(page: Page, opcoes: { conflitoAtivo?: boolean } = {}) {
  const usuarios: Usuario[] = [
    {
      id: ID_MASTER,
      name: 'Marcos Master',
      email: 'marcos@example.com',
      role: 'Master',
      isActive: true,
      createdAt: '2026-08-03T12:00:00Z',
    },
    {
      id: ID_ADMIN,
      name: 'Alice Admin',
      email: 'alice@example.com',
      role: 'Admin',
      isActive: true,
      createdAt: '2026-08-20T12:00:00Z',
    },
    {
      id: ID_CLIENTE,
      name: 'Ana Cliente',
      email: 'ana@example.com',
      role: 'Client',
      isActive: true,
      createdAt: '2026-09-15T12:00:00Z',
    },
  ];
  let vinculadas = [OBRAS[0] as (typeof OBRAS)[number]];
  const chamadas: Chamadas = { listas: 0, postsUsuario: [], patches: [], vinculos: [], desvinculos: [] };

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const metodo = req.method();

    if (metodo === 'GET' && path === '/users') {
      chamadas.listas += 1;
      return route.fulfill({ json: usuarios });
    }
    if (metodo === 'POST' && path === '/users') {
      const body = req.postDataJSON() as Record<string, string>;
      chamadas.postsUsuario.push({ auth: req.headers().authorization ?? '', body });
      const novo: Usuario = {
        id: '10000000-0000-0000-0000-0000000000aa',
        name: body.name ?? '',
        email: body.email ?? '',
        role: body.role === 'admin' ? 'Admin' : body.role === 'master' ? 'Master' : 'Client',
        isActive: true,
        createdAt: '2026-10-12T12:00:00Z',
      };
      usuarios.push(novo);
      return route.fulfill({ status: 201, json: novo });
    }
    const ativo = /^\/users\/([^/]+)\/ativo$/.exec(path);
    if (metodo === 'PATCH' && ativo) {
      const body = req.postDataJSON() as { isActive: boolean };
      chamadas.patches.push({ id: ativo[1] ?? '', body });
      if (opcoes.conflitoAtivo)
        return route.fulfill({ status: 409, json: { message: 'Voce nao pode desativar a si mesmo.' } });
      const alvo = usuarios.find((u) => u.id === ativo[1]);
      if (!alvo) return route.fulfill({ status: 404, json: {} });
      alvo.isActive = body.isActive;
      return route.fulfill({ status: 204 });
    }
    const vinculo = /^\/users\/([^/]+)\/obras\/([^/]+)$/.exec(path);
    if (metodo === 'POST' && vinculo) {
      chamadas.vinculos.push(vinculo[2] ?? '');
      const obra = OBRAS.find((o) => o.id === vinculo[2]);
      if (obra && !vinculadas.some((o) => o.id === obra.id)) vinculadas = [...vinculadas, obra];
      return route.fulfill({ status: 204 });
    }
    if (metodo === 'DELETE' && vinculo) {
      chamadas.desvinculos.push(vinculo[2] ?? '');
      vinculadas = vinculadas.filter((o) => o.id !== vinculo[2]);
      return route.fulfill({ status: 204 });
    }
    const detalhe = /^\/users\/([^/]+)$/.exec(path);
    if (metodo === 'GET' && detalhe) {
      const alvo = usuarios.find((u) => u.id === detalhe[1]);
      if (!alvo) return route.fulfill({ status: 404, json: {} });
      return route.fulfill({ json: { ...alvo, obras: vinculadas } });
    }
    if (metodo === 'GET' && path === '/obras') {
      return route.fulfill({
        json: {
          totalItems: OBRAS.length,
          pageIndex: 0,
          pageSize: 100,
          items: OBRAS.map((o) => ({
            id: o.id,
            nome: o.nome,
            endereco: null,
            valorContratado: 100000,
            dataInicio: '2026-01-10',
            dataPrevisaoTermino: '2026-12-31',
            status: 'EmAndamento',
            createdAt: '2026-01-05T12:00:00Z',
          })),
        },
      });
    }
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${path}` } });
  });
  return chamadas;
}

test('Master abre a tela pelo menu e vê a lista com perfil, situação e data', async ({ page }) => {
  await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin');
  await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link', { name: 'Gestão de usuários' })
    .click();

  await expect(page).toHaveURL('/admin/usuarios');
  await expect(page.getByRole('heading', { name: 'Gestão de usuários' })).toBeVisible();
  const linha = page.getByRole('row').filter({ hasText: 'Alice Admin' });
  await expect(linha).toContainText('alice@example.com');
  await expect(linha).toContainText('Administrador');
  await expect(linha).toContainText('Ativo');
  await expect(linha).toContainText('20/08/2026');
  await expect(page.getByRole('row').filter({ hasText: 'Ana Cliente' })).toContainText('Cliente');
  await expect(page.getByRole('row').filter({ hasText: 'Marcos Master' })).not.toContainText(ID_MASTER);
});

test('Master cria um usuário: POST com o corpo do backend, a senha some da tela e a lista mostra o novo', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/usuarios');
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  const dialog = page.getByRole('dialog', { name: 'Novo usuário' });
  await dialog.getByLabel('Nome').fill('Maria Silva');
  await dialog.getByLabel('E-mail').fill('maria@example.com');
  await dialog.getByLabel('Senha').fill(SENHA);
  await expect(dialog.getByLabel('Senha')).toHaveAttribute('type', 'password');
  await dialog.getByLabel('Perfil').selectOption({ label: 'Administrador' });
  await dialog.getByRole('button', { name: 'Criar usuário' }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Usuário criado.')).toBeVisible();
  expect(chamadas.postsUsuario).toHaveLength(1);
  expect(chamadas.postsUsuario[0]?.auth).toBe('Bearer token-sintetico');
  expect(chamadas.postsUsuario[0]?.body).toEqual({
    name: 'Maria Silva',
    email: 'maria@example.com',
    password: SENHA,
    role: 'admin',
  });
  const nova = page.getByRole('row').filter({ hasText: 'maria@example.com' });
  await expect(nova).toContainText('Administrador');
  await expect(page.locator('body')).not.toContainText(SENHA);
});

test('senha fraca é recusada no navegador e nada é enviado', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/usuarios');
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  const dialog = page.getByRole('dialog', { name: 'Novo usuário' });
  await dialog.getByLabel('Nome').fill('Maria');
  await dialog.getByLabel('E-mail').fill('maria@example.com');
  await dialog.getByLabel('Senha').fill('fraca');
  await dialog.getByRole('button', { name: 'Criar usuário' }).click();

  await expect(dialog.getByLabel('Senha')).toHaveAccessibleDescription(/no mínimo 8 caracteres/);
  expect(chamadas.postsUsuario).toHaveLength(0);
});

test('desativar pede confirmação: cancelar não envia; confirmar envia {isActive:false} e a linha vira Inativo', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/usuarios');
  await page.getByRole('button', { name: 'Desativar Alice Admin' }).click();
  let dialog = page.getByRole('dialog', { name: 'Desativar usuário' });
  await expect(dialog).toContainText('Sessões já abertas podem continuar ativas até expirarem.');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toHaveCount(0);
  expect(chamadas.patches).toHaveLength(0);

  await page.getByRole('button', { name: 'Desativar Alice Admin' }).click();
  dialog = page.getByRole('dialog', { name: 'Desativar usuário' });
  await dialog.getByRole('button', { name: 'Desativar' }).click();

  await expect(dialog).toHaveCount(0);
  expect(chamadas.patches).toEqual([{ id: ID_ADMIN, body: { isActive: false } }]);
  await expect(page.getByText('Usuário desativado.')).toBeVisible();
  const linha = page.getByRole('row').filter({ hasText: 'Alice Admin' });
  await expect(linha.getByText('Inativo', { exact: true })).toBeVisible();
  await expect(linha.getByRole('button', { name: 'Reativar Alice Admin' })).toBeVisible();
});

test('409 ao desativar mostra o texto fixo em português e o diálogo continua aberto', async ({ page }) => {
  await mockApi(page, { conflitoAtivo: true });
  await entrarComo(page, 'Master');

  await page.goto('/admin/usuarios');
  await page.getByRole('button', { name: 'Desativar Marcos Master' }).click();
  const dialog = page.getByRole('dialog', { name: 'Desativar usuário' });
  await dialog.getByRole('button', { name: 'Desativar' }).click();

  await expect(dialog.getByRole('alert')).toContainText('Você não pode desativar a si mesmo');
  await expect(dialog).not.toContainText('Voce nao pode');
  await expect(dialog).toBeVisible();
});

test('vincular e desvincular obra de um cliente (com confirmação) e "Obras" só aparece para Cliente', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/usuarios');
  await expect(page.getByRole('button', { name: /^Obras de / })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Obras de Alice Admin' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Obras de Ana Cliente' }).click();
  const dialog = page.getByRole('dialog', { name: 'Obras de Ana Cliente' });
  const lista = dialog.getByRole('list', { name: 'Obras vinculadas' });
  await expect(lista).toContainText('Residencial Aurora');

  await expect(dialog.getByRole('option', { name: 'Residencial Aurora' })).toHaveCount(0);
  await dialog.getByLabel('Vincular a uma obra').selectOption({ label: 'Edifício Boa Vista' });
  await dialog.getByRole('button', { name: 'Vincular', exact: true }).click();
  await expect(lista).toContainText('Edifício Boa Vista');
  expect(chamadas.vinculos).toEqual([OBRA_B]);

  await dialog.getByRole('button', { name: 'Desvincular Residencial Aurora' }).click();
  await expect(dialog.getByText('Desvincular Residencial Aurora?')).toBeVisible();
  expect(chamadas.desvinculos).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Desvincular', exact: true }).click();

  await expect(lista).not.toContainText('Residencial Aurora');
  await expect(lista).toContainText('Edifício Boa Vista');
  expect(chamadas.desvinculos).toEqual([OBRA_A]);
  await expect(dialog).not.toContainText(OBRA_A);
});

test('Admin não vê o item no menu e, pela URL, vai para "Sem permissão" sem pedir usuários', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin');
  await expect(page.getByRole('link', { name: 'Meus projetos' })).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gestão de usuários' })).toHaveCount(0);

  await page.goto('/admin/usuarios');
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  expect(chamadas.listas).toBe(0);
});

test('Cliente é barrado e deslogado vai para o login', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/admin/usuarios');
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  expect(chamadas.listas).toBe(0);

  const limpo = await page.context().newPage();
  await mockApi(limpo);
  await limpo.goto('/admin/usuarios');
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});
