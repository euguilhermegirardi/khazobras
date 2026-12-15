import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Dados sintéticos; contrato de backend/docs/API.md.
const API = 'http://localhost:5285';
const ATUAL = 'SenhaAntiga1'; // trellis:allow-secret (fixture sintética)
const NOVA = 'NovaSenha567'; // trellis:allow-secret (fixture sintética)

interface Empresa {
  nome: string;
  cnpjCpf: string | null;
  engenheiroResponsavel: string | null;
  crea: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  updatedAt: string | null;
}

interface Membro {
  id: string;
  nome: string;
  funcao: string | null;
  contato: string | null;
  valorDiaria: number | null;
  status: 'Ativo' | 'Inativo';
  createdAt: string;
  updatedAt: string;
}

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
  total: number;
  putsEmpresa: { auth: string; body: Record<string, unknown> }[];
  postsEquipe: Record<string, unknown>[];
  senhas: { auth: string; body: Record<string, unknown> }[];
}

/** API em memória da Administração: empresa (linha única), equipe e troca da própria senha. */
async function mockApi(page: Page, opcoes: { empresaVazia?: boolean; senhaErrada?: boolean } = {}) {
  let empresa: Empresa = opcoes.empresaVazia
    ? {
        nome: '',
        cnpjCpf: null,
        engenheiroResponsavel: null,
        crea: null,
        telefone: null,
        email: null,
        endereco: null,
        updatedAt: null,
      }
    : {
        nome: 'Khaz Engenharia',
        cnpjCpf: '12.345.678/0001-95',
        engenheiroResponsavel: 'Rafael Monteiro',
        crea: 'CREA-SP 0000000000',
        telefone: '(11) 4002-8922',
        email: 'contato@khaz.example.com',
        endereco: 'Rua das Flores, 100 - São Paulo/SP',
        updatedAt: '2026-12-10T12:00:00Z',
      };
  const equipe: Membro[] = [
    {
      id: '30000000-0000-0000-0000-000000000001',
      nome: 'Rafael Monteiro',
      funcao: 'Engenheiro civil',
      contato: null,
      valorDiaria: 850,
      status: 'Ativo',
      createdAt: '2026-11-01T12:00:00Z',
      updatedAt: '2026-11-01T12:00:00Z',
    },
  ];
  const chamadas: Chamadas = { total: 0, putsEmpresa: [], postsEquipe: [], senhas: [] };

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const metodo = req.method();
    chamadas.total += 1;

    if (metodo === 'GET' && path === '/empresa') return route.fulfill({ json: empresa });
    if (metodo === 'PUT' && path === '/empresa') {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.putsEmpresa.push({ auth: req.headers().authorization ?? '', body });
      empresa = { ...(body as unknown as Empresa), updatedAt: '2026-12-14T12:00:00Z' };
      return route.fulfill({ json: empresa });
    }
    if (metodo === 'GET' && path === '/equipe') return route.fulfill({ json: equipe });
    if (metodo === 'POST' && path === '/equipe') {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.postsEquipe.push(body);
      const novo: Membro = {
        id: '30000000-0000-0000-0000-0000000000aa',
        nome: String(body.nome),
        funcao: (body.funcao as string | null) ?? null,
        contato: (body.contato as string | null) ?? null,
        valorDiaria: (body.valorDiaria as number | null) ?? null,
        status: body.status === 'inativo' ? 'Inativo' : 'Ativo',
        createdAt: '2026-12-14T12:00:00Z',
        updatedAt: '2026-12-14T12:00:00Z',
      };
      equipe.push(novo);
      return route.fulfill({ status: 201, json: novo });
    }
    if (metodo === 'POST' && path === '/users/me/senha') {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.senhas.push({ auth: req.headers().authorization ?? '', body });
      if (opcoes.senhaErrada) return route.fulfill({ status: 400, json: { message: 'Senha atual incorreta.' } });
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${path}` } });
  });
  return chamadas;
}

test('Admin abre Administração pelo menu, salva a empresa, adiciona um colaborador e troca a senha', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin');
  await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link', { name: 'Administração' })
    .click();
  await expect(page).toHaveURL('/admin/administracao');
  await expect(page.getByRole('heading', { level: 1, name: 'Administração' })).toBeVisible();

  // Empresa
  await expect(page.getByLabel('Nome da empresa')).toHaveValue('Khaz Engenharia');
  await page.getByLabel('Telefone').fill('(11) 90000-1111');
  await page.getByRole('button', { name: 'Salvar dados da empresa' }).click();
  await expect(page.getByText('Dados da empresa salvos.')).toBeVisible();
  expect(chamadas.putsEmpresa).toHaveLength(1);
  expect(chamadas.putsEmpresa[0]?.auth).toBe('Bearer token-sintetico');
  expect(chamadas.putsEmpresa[0]?.body).toMatchObject({ nome: 'Khaz Engenharia', telefone: '(11) 90000-1111' });

  // Equipe
  await expect(page.getByRole('row').filter({ hasText: 'Rafael Monteiro' })).toContainText('R$');
  await page.getByRole('button', { name: 'Adicionar colaborador' }).click();
  const dialog = page.getByRole('dialog', { name: 'Adicionar colaborador' });
  await dialog.getByLabel('Nome').fill('Carlos Lima');
  await dialog.getByLabel('Função').fill('Pedreiro');
  await dialog.getByLabel('Valor da diária (R$)').fill('200,50');
  await dialog.getByRole('button', { name: 'Adicionar colaborador' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Colaborador adicionado.')).toBeVisible();
  expect(chamadas.postsEquipe).toEqual([
    { nome: 'Carlos Lima', funcao: 'Pedreiro', contato: null, valorDiaria: 200.5, status: 'ativo' },
  ]);
  const nova = page.getByRole('row').filter({ hasText: 'Carlos Lima' });
  await expect(nova).toContainText('R$');
  await expect(nova).toContainText('Ativo');
  await expect(page.getByRole('button', { name: 'Adicionar colaborador' })).toBeFocused();

  // Segurança
  await page.getByRole('tab', { name: 'Segurança' }).click();
  await page.getByLabel('Senha atual', { exact: true }).fill(ATUAL);
  await page.getByLabel('Nova senha', { exact: true }).fill(NOVA);
  await page.getByLabel('Confirmar nova senha').fill(NOVA);
  await expect(page.getByLabel('Nova senha', { exact: true })).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Alterar senha' }).click();
  await expect(page.getByText('Senha alterada com sucesso.')).toBeVisible();
  expect(chamadas.senhas).toHaveLength(1);
  expect(chamadas.senhas[0]?.auth).toBe('Bearer token-sintetico');
  expect(chamadas.senhas[0]?.body).toEqual({ senhaAtual: ATUAL, novaSenha: NOVA });
  await expect(page.getByLabel('Senha atual', { exact: true })).toHaveValue('');
  await expect(page.locator('body')).not.toContainText(NOVA);
  const guardado = await page.evaluate(
    () => JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...window.localStorage }),
  );
  expect(guardado).not.toContain(NOVA);
  expect(guardado).not.toContain(ATUAL);
});

test('senha atual errada: o erro fica no campo e a pessoa continua logada na tela', async ({ page }) => {
  const chamadas = await mockApi(page, { senhaErrada: true });
  await entrarComo(page, 'Master');

  await page.goto('/admin/administracao');
  await page.getByRole('tab', { name: 'Segurança' }).click();
  await page.getByLabel('Senha atual', { exact: true }).fill(ATUAL);
  await page.getByLabel('Nova senha', { exact: true }).fill(NOVA);
  await page.getByLabel('Confirmar nova senha').fill(NOVA);
  await page.getByRole('button', { name: 'Alterar senha' }).click();

  await expect(page.getByLabel('Senha atual', { exact: true })).toHaveAccessibleDescription('Senha atual incorreta.');
  expect(chamadas.senhas).toHaveLength(1);
  await expect(page.getByRole('heading', { level: 1, name: 'Administração' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toHaveCount(0);
});

test('empresa ainda não cadastrada: aviso informativo e a primeira gravação cria o cadastro', async ({ page }) => {
  const chamadas = await mockApi(page, { empresaVazia: true });
  await entrarComo(page, 'Admin');

  await page.goto('/admin/administracao');
  await expect(page.getByText(/ainda não foram cadastrados/)).toBeVisible();
  await page.getByLabel('Nome da empresa').fill('Khaz Engenharia');
  await page.getByRole('button', { name: 'Salvar dados da empresa' }).click();

  await expect(page.getByText('Dados da empresa salvos.')).toBeVisible();
  await expect(page.getByText(/ainda não foram cadastrados/)).toHaveCount(0);
  expect(chamadas.putsEmpresa).toHaveLength(1);
});

test('Cliente é barrado em /admin/administracao sem nenhuma chamada à API; deslogado vai ao login', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/admin/administracao');
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByLabel('Nome da empresa')).toHaveCount(0);
  const empresaOuEquipe = chamadas.total;
  expect(empresaOuEquipe).toBe(0);

  const limpo = await page.context().newPage();
  await mockApi(limpo);
  await limpo.goto('/admin/administracao');
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});
