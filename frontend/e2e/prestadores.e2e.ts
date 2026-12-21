import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Parte dos dados vem dos mocks de captura
// (e2e/mocks/prestadores.json e hub-admin.json), para provar que eles seguem o contrato de backend/docs/API.md.
const API = 'http://localhost:5285';
const OBRA = 'a1';
const BASE = `/obras/${OBRA}/prestadores`;

const dashboardAdmin = JSON.parse(readFileSync(new URL('./mocks/dashboard-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras/*/dashboard-admin': unknown;
};

interface Prestador {
  id: string;
  obraId: string;
  nome: string;
  funcao: string | null;
  valorContrato: number | null;
  createdAt: string;
  updatedAt: string;
}

const mock = JSON.parse(readFileSync(new URL('./mocks/prestadores.json', import.meta.url), 'utf8')) as {
  'GET /obras/a1/prestadores': Prestador[];
};
const hub = JSON.parse(readFileSync(new URL('./mocks/hub-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras': unknown;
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
  /** Toda chamada que chegou à API simulada (inclusive as de outras telas). */
  total: number;
  /** Chamadas a prestadores. */
  prestadores: number;
  consultas: string[];
  posts: { auth: string; body: Record<string, unknown> }[];
  puts: { id: string; body: Record<string, unknown> }[];
  deletes: string[];
  semMock: string[];
}

/** API em memória de Prestadores (rotas aninhadas na obra): GET com `busca`, POST 201, PUT 200 e DELETE 204. */
async function mockApi(page: Page) {
  let lista: Prestador[] = mock['GET /obras/a1/prestadores'].map((p) => ({ ...p }));
  const chamadas: Chamadas = { total: 0, prestadores: 0, consultas: [], posts: [], puts: [], deletes: [], semMock: [] };

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();
    chamadas.total += 1;

    if (metodo === 'GET' && url.pathname === '/obras') return route.fulfill({ json: hub['GET /obras'] });
    if (metodo === 'GET' && url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });

    if (metodo === 'GET' && url.pathname === BASE) {
      chamadas.prestadores += 1;
      chamadas.consultas.push(url.search);
      const busca = (url.searchParams.get('busca') ?? '').toLowerCase();
      const filtrada = lista
        .filter((p) => !busca || p.nome.toLowerCase().includes(busca) || (p.funcao ?? '').toLowerCase().includes(busca))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      return route.fulfill({ json: filtrada });
    }
    if (metodo === 'POST' && url.pathname === BASE) {
      chamadas.prestadores += 1;
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.posts.push({ auth: req.headers().authorization ?? '', body });
      const novo: Prestador = {
        id: '50000000-0000-0000-0000-0000000000aa',
        obraId: OBRA,
        nome: String(body.nome),
        funcao: (body.funcao as string | null) ?? null,
        valorContrato: (body.valorContrato as number | null) ?? null,
        createdAt: '2026-12-15T12:00:00Z',
        updatedAt: '2026-12-15T12:00:00Z',
      };
      lista = [...lista, novo];
      return route.fulfill({ status: 201, json: novo, headers: { Location: `${BASE}/${novo.id}` } });
    }
    const alvo = new RegExp(`^${BASE}/([^/]+)$`).exec(url.pathname)?.[1];
    if (alvo && metodo === 'PUT') {
      chamadas.prestadores += 1;
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.puts.push({ id: alvo, body });
      const atual = lista.find((p) => p.id === alvo);
      if (!atual) return route.fulfill({ status: 404, json: {} });
      const novo = { ...atual, ...(body as Partial<Prestador>), updatedAt: '2026-12-15T13:00:00Z' };
      lista = lista.map((p) => (p.id === alvo ? novo : p));
      return route.fulfill({ json: novo });
    }
    if (alvo && metodo === 'DELETE') {
      chamadas.prestadores += 1;
      chamadas.deletes.push(alvo);
      if (!lista.some((p) => p.id === alvo)) return route.fulfill({ status: 404, json: {} });
      lista = lista.filter((p) => p.id !== alvo);
      return route.fulfill({ status: 204 });
    }
    // A página inicial da obra (admin) agora é o dashboard; o teste passa por ela antes de abrir o menu.
    if (metodo === 'GET' && url.pathname === `/obras/${OBRA}/dashboard-admin`) {
      return route.fulfill({ json: dashboardAdmin['GET /obras/*/dashboard-admin'] });
    }
    chamadas.semMock.push(`${metodo} ${url.pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return chamadas;
}

const valorDoCartao = (page: Page) => page.getByText('Total contratado').locator('xpath=following-sibling::p[1]');

test('Admin abre a obra, entra em Prestadores pelo menu, busca, cria, edita e remove', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin');
  await page.getByRole('link', { name: /Residencial Aurora/ }).click();
  await expect(page).toHaveURL(`/admin/obras/${OBRA}`);
  await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link', { name: 'Prestadores' })
    .click();
  await expect(page).toHaveURL(`/admin/obras/${OBRA}/prestadores`);
  await expect(page.getByRole('heading', { level: 1, name: 'Prestadores' })).toBeVisible();

  // Lista do mock: 7 prestadores; os nulos aparecem como "—"; total = soma dos valores presentes
  await expect(page.getByRole('row')).toHaveCount(8);
  await expect(page.getByRole('row').filter({ hasText: 'Carlos Pedreiro' })).toContainText('R$ 15.000,50');
  await expect(page.getByRole('row').filter({ hasText: 'João Ajudante' })).toContainText('—');
  // 15000,50 + 98500 + 22300,90 + 18750 + 1250000 = 1.404.551,40
  await expect(valorDoCartao(page)).toHaveText('R$ 1.404.551,40');
  await expect(page.getByText('7 prestadores')).toBeVisible();

  // Busca (debounce): uma só consulta com `busca`; o total não muda
  await page.getByLabel('Buscar').fill('eletricista');
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(page.getByRole('row').filter({ hasText: 'Eletricista Marcos Souza' })).toBeVisible();
  expect(chamadas.consultas.filter((q) => q.includes('busca'))).toEqual(['?busca=eletricista']);
  await expect(valorDoCartao(page)).toHaveText('R$ 1.404.551,40');
  await page.getByLabel('Buscar').fill('');
  await expect(page.getByRole('row')).toHaveCount(8);
  expect(chamadas.consultas.some((q) => /busca=(&|$)/.test(q))).toBe(false);

  // Criar
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  const novo = page.getByRole('dialog', { name: 'Adicionar prestador' });
  await novo.getByLabel('Nome').fill('Gesseiro Lima');
  await novo.getByLabel('Função').fill('Gesseiro');
  await novo.getByLabel('Valor do contrato (R$)').fill('8000,50');
  await novo.getByRole('button', { name: 'Adicionar prestador' }).click();
  await expect(novo).toHaveCount(0);
  await expect(page.getByText('Prestador adicionado.')).toBeVisible();
  expect(chamadas.posts).toHaveLength(1);
  expect(chamadas.posts[0]?.auth).toBe('Bearer token-sintetico');
  expect(chamadas.posts[0]?.body).toEqual({ nome: 'Gesseiro Lima', funcao: 'Gesseiro', valorContrato: 8000.5 });
  await expect(page.getByRole('row').filter({ hasText: 'Gesseiro Lima' })).toContainText('R$ 8.000,50');
  await expect(valorDoCartao(page)).toHaveText('R$ 1.412.551,90');
  await expect(page.getByRole('button', { name: 'Adicionar', exact: true })).toBeFocused();

  // Editar
  await page.getByRole('button', { name: 'Editar Gesseiro Lima' }).click();
  const edicao = page.getByRole('dialog', { name: 'Editar prestador' });
  await edicao.getByLabel('Valor do contrato (R$)').fill('9000');
  await edicao.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(edicao).toHaveCount(0);
  await expect(page.getByText('Prestador atualizado.')).toBeVisible();
  expect(chamadas.puts).toEqual([
    {
      id: '50000000-0000-0000-0000-0000000000aa',
      body: { nome: 'Gesseiro Lima', funcao: 'Gesseiro', valorContrato: 9000 },
    },
  ]);
  await expect(page.getByRole('row').filter({ hasText: 'Gesseiro Lima' })).toContainText('R$ 9.000,00');

  // Remover (confirmação obrigatória)
  await page.getByRole('button', { name: 'Remover Gesseiro Lima' }).click();
  const remocao = page.getByRole('dialog', { name: 'Remover prestador' });
  await expect(remocao).toContainText('definitiva');
  expect(chamadas.deletes).toHaveLength(0);
  await remocao.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(remocao).toHaveCount(0);
  await expect(page.getByText('Prestador removido.')).toBeVisible();
  expect(chamadas.deletes).toEqual(['50000000-0000-0000-0000-0000000000aa']);
  await expect(page.getByRole('row').filter({ hasText: 'Gesseiro Lima' })).toHaveCount(0);
  await expect(valorDoCartao(page)).toHaveText('R$ 1.404.551,40');
  expect(chamadas.semMock).toEqual([]);
});

test('Master também acessa; Prestadores é o último item do bloco da obra', async ({ page }) => {
  await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto(`/admin/obras/${OBRA}/prestadores`);
  await expect(page.getByRole('heading', { level: 1, name: 'Prestadores' })).toBeVisible();
  const hrefs = await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
  const daObra = hrefs.filter((h) => h.startsWith(`/admin/obras/${OBRA}`));
  expect(daObra).toHaveLength(16);
  expect(daObra[daObra.length - 1]).toBe(`/admin/obras/${OBRA}/prestadores`);
});

test('Cliente é barrado em /admin/obras/:id/prestadores sem nenhuma chamada a prestadores; deslogado vai ao login', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto(`/admin/obras/${OBRA}/prestadores`);
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText('Carlos Pedreiro')).toHaveCount(0);
  await expect(page.getByText('Total contratado')).toHaveCount(0);
  expect(chamadas.prestadores).toBe(0);

  const limpo = await page.context().newPage();
  const chamadasLimpo = await mockApi(limpo);
  await limpo.goto(`/admin/obras/${OBRA}/prestadores`);
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  expect(chamadasLimpo.prestadores).toBe(0);
});
