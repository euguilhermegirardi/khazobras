import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Parte dos dados vem do mock de captura da tela
// (e2e/mocks/fornecedores.json), para provar que ele segue o contrato de backend/docs/API.md.
const API = 'http://localhost:5285';

interface Fornecedor {
  id: string;
  nome: string;
  cnpjCpf: string | null;
  contato: string | null;
  categoria: string | null;
  ativo: boolean;
  createdAt: string;
  updatedAt: string;
}

const mock = JSON.parse(readFileSync(new URL('./mocks/fornecedores.json', import.meta.url), 'utf8')) as {
  'GET /fornecedores': Fornecedor[];
};

async function entrarComo(page: Page, role: 'Admin' | 'Master' | 'Client') {
  await page.addInitScript((papel) => {
    sessionStorage.setItem(
      'khazobras.session',
      JSON.stringify({
        token: 'token-sintetico', // trellis:allow-secret (fixture sintética)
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
  consultas: string[];
  posts: { auth: string; body: Record<string, unknown> }[];
  puts: { id: string; body: Record<string, unknown> }[];
  deletes: string[];
}

/** API em memória de Fornecedores: GET com `busca`/`ativo`/`categoria`, POST 201, PUT 200 e DELETE 204. */
async function mockApi(page: Page) {
  let lista: Fornecedor[] = mock['GET /fornecedores'].map((f) => ({ ...f }));
  const chamadas: Chamadas = { total: 0, consultas: [], posts: [], puts: [], deletes: [] };

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();
    chamadas.total += 1;

    if (metodo === 'GET' && url.pathname === '/fornecedores') {
      chamadas.consultas.push(url.search);
      const busca = (url.searchParams.get('busca') ?? '').toLowerCase();
      const ativo = url.searchParams.get('ativo');
      const categoria = (url.searchParams.get('categoria') ?? '').toLowerCase();
      const filtrada = lista
        .filter(
          (f) => !busca || [f.nome, f.contato ?? '', f.cnpjCpf ?? ''].some((t) => t.toLowerCase().includes(busca)),
        )
        .filter((f) => ativo === null || String(f.ativo) === ativo)
        .filter((f) => !categoria || (f.categoria ?? '').toLowerCase() === categoria)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      return route.fulfill({ json: filtrada });
    }
    if (metodo === 'POST' && url.pathname === '/fornecedores') {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.posts.push({ auth: req.headers().authorization ?? '', body });
      const novo: Fornecedor = {
        id: '40000000-0000-0000-0000-0000000000aa',
        nome: String(body.nome),
        cnpjCpf: (body.cnpjCpf as string | null) ?? null,
        contato: (body.contato as string | null) ?? null,
        categoria: (body.categoria as string | null) ?? null,
        ativo: body.ativo !== false,
        createdAt: '2026-12-15T12:00:00Z',
        updatedAt: '2026-12-15T12:00:00Z',
      };
      lista = [...lista, novo];
      return route.fulfill({ status: 201, json: novo });
    }
    const alvo = /^\/fornecedores\/([^/]+)$/.exec(url.pathname)?.[1];
    if (alvo && metodo === 'PUT') {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.puts.push({ id: alvo, body });
      const atual = lista.find((f) => f.id === alvo);
      if (!atual) return route.fulfill({ status: 404, json: {} });
      const novo = { ...atual, ...(body as Partial<Fornecedor>), updatedAt: '2026-12-15T13:00:00Z' };
      lista = lista.map((f) => (f.id === alvo ? novo : f));
      return route.fulfill({ json: novo });
    }
    if (alvo && metodo === 'DELETE') {
      chamadas.deletes.push(alvo);
      if (!lista.some((f) => f.id === alvo)) return route.fulfill({ status: 404, json: {} });
      lista = lista.filter((f) => f.id !== alvo);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return chamadas;
}

test('Admin abre Fornecedores pelo menu, busca, cria, desativa e remove', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin');
  await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link', { name: 'Fornecedores' })
    .click();
  await expect(page).toHaveURL('/admin/fornecedores');
  await expect(page.getByRole('heading', { level: 1, name: 'Fornecedores' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Cimento Forte Ltda' })).toContainText('Ativo');
  await expect(page.getByRole('row').filter({ hasText: 'Madeireira Boa Vista' })).toContainText('Inativo');
  await expect(page.getByRole('row').filter({ hasText: 'Pedreira São Jorge' })).toContainText('—');
  // 6 dos 7 do mock estão ativos
  await expect(page.getByText('Fornecedores ativos').locator('xpath=following-sibling::p')).toHaveText('6');

  // Busca (com debounce): uma só consulta com `busca`, sem `ativo` vazio
  await page.getByLabel('Buscar').fill('elétrica');
  await expect(page.getByRole('row').filter({ hasText: 'Elétrica Santos' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Cimento Forte Ltda' })).toHaveCount(0);
  expect(chamadas.consultas.filter((q) => q.includes('busca'))).toEqual(['?busca=el%C3%A9trica']);
  expect(chamadas.consultas.some((q) => /ativo=(&|$)/.test(q))).toBe(false);
  await page.getByLabel('Buscar').fill('');
  await expect(page.getByRole('row').filter({ hasText: 'Cimento Forte Ltda' })).toBeVisible();

  // Criar
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  const novo = page.getByRole('dialog', { name: 'Adicionar fornecedor' });
  await novo.getByLabel('Nome').fill('Vidraçaria Cristal');
  await novo.getByLabel('Categoria').fill('Vidros');
  await novo.getByRole('button', { name: 'Adicionar fornecedor' }).click();
  await expect(novo).toHaveCount(0);
  await expect(page.getByText('Fornecedor adicionado.')).toBeVisible();
  expect(chamadas.posts).toHaveLength(1);
  expect(chamadas.posts[0]?.auth).toBe('Bearer token-sintetico');
  expect(chamadas.posts[0]?.body).toEqual({
    nome: 'Vidraçaria Cristal',
    cnpjCpf: null,
    contato: null,
    categoria: 'Vidros',
    ativo: true,
  });
  await expect(page.getByRole('row').filter({ hasText: 'Vidraçaria Cristal' })).toContainText('Vidros');
  await expect(page.getByRole('button', { name: 'Adicionar', exact: true })).toBeFocused();

  // Editar (desativar)
  await page.getByRole('button', { name: 'Editar Vidraçaria Cristal' }).click();
  const edicao = page.getByRole('dialog', { name: 'Editar fornecedor' });
  await edicao.getByLabel('Situação').selectOption('inativo');
  await edicao.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(edicao).toHaveCount(0);
  await expect(page.getByText('Fornecedor atualizado.')).toBeVisible();
  expect(chamadas.puts).toEqual([
    {
      id: '40000000-0000-0000-0000-0000000000aa',
      body: { nome: 'Vidraçaria Cristal', cnpjCpf: null, contato: null, categoria: 'Vidros', ativo: false },
    },
  ]);
  await expect(page.getByRole('row').filter({ hasText: 'Vidraçaria Cristal' })).toContainText('Inativo');

  // Remover (confirmação obrigatória)
  await page.getByRole('button', { name: 'Remover Vidraçaria Cristal' }).click();
  const remocao = page.getByRole('dialog', { name: 'Remover fornecedor' });
  await expect(remocao).toContainText('definitiva');
  expect(chamadas.deletes).toHaveLength(0);
  await remocao.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(remocao).toHaveCount(0);
  await expect(page.getByText('Fornecedor removido.')).toBeVisible();
  expect(chamadas.deletes).toEqual(['40000000-0000-0000-0000-0000000000aa']);
  await expect(page.getByRole('row').filter({ hasText: 'Vidraçaria Cristal' })).toHaveCount(0);
});

test('Master também acessa; o menu mostra Fornecedores antes de Gestão de usuários e Administração', async ({
  page,
}) => {
  await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/fornecedores');
  await expect(page.getByRole('heading', { level: 1, name: 'Fornecedores' })).toBeVisible();
  const nomes = await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link').allTextContents();
  // "Pipeline" entrou depois, entre Fornecedores e Gestão de usuários: vale a ordem relativa, não a vizinhança.
  const rotulos = nomes.map((n) => n.trim());
  const posicao = (rotulo: string) => rotulos.indexOf(rotulo);
  expect(posicao('Fornecedores')).toBeGreaterThanOrEqual(0);
  expect(posicao('Fornecedores')).toBeLessThan(posicao('Gestão de usuários'));
  expect(posicao('Gestão de usuários')).toBeLessThan(posicao('Administração'));
});

test('Cliente é barrado em /admin/fornecedores sem nenhuma chamada à API; deslogado vai ao login', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/admin/fornecedores');
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText('Cimento Forte Ltda')).toHaveCount(0);
  expect(chamadas.total).toBe(0);

  const limpo = await page.context().newPage();
  await mockApi(limpo);
  await limpo.goto('/admin/fornecedores');
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});
