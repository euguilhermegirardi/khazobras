import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Mocks de captura: cronograma-admin.json e dashboard-admin.json.
const API = 'http://localhost:5285';

const lerMock = (arquivo: string) =>
  JSON.parse(readFileSync(new URL(`./mocks/${arquivo}`, import.meta.url), 'utf8')) as Record<string, unknown>;

const cronograma = lerMock('cronograma-admin.json');
const dashboard = lerMock('dashboard-admin.json');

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

async function mockApi(page: Page) {
  const chamadas = { curva: [] as string[], autorizacoes: [] as string[], etapas: 0, semMock: [] as string[] };
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    const metodo = req.method();
    if (metodo === 'GET' && pathname === '/obras') return route.fulfill({ json: cronograma['GET /obras'] });
    if (metodo === 'GET' && pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });
    if (metodo === 'GET' && pathname === '/obras/a1/dashboard-admin') {
      return route.fulfill({ json: dashboard['GET /obras/*/dashboard-admin'] });
    }
    if (metodo === 'GET' && pathname === '/obras/a1/curva-s') {
      chamadas.curva.push(pathname);
      chamadas.autorizacoes.push(req.headers().authorization ?? '');
      return route.fulfill({ json: cronograma['GET /obras/a1/curva-s'] });
    }
    if (metodo === 'GET' && pathname === '/obras/a1/etapas') {
      chamadas.etapas += 1;
      return route.fulfill({ json: cronograma['GET /obras/a1/etapas'] });
    }
    chamadas.semMock.push(`${metodo} ${pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${pathname}` } });
  });
  return chamadas;
}

test('Admin abre o Cronograma pelo menu da obra e vê a Curva S com KPIs, avisos, legenda e tabela', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin/obras/a1');
  await expect(page.getByRole('heading', { level: 1, name: 'Residencial Aurora' })).toBeVisible();

  const navegacao = page.getByRole('navigation', { name: 'Navegação principal' });
  await navegacao.getByRole('link', { name: 'Cronograma' }).click();

  await expect(page).toHaveURL(/\/admin\/obras\/a1\/cronograma$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Cronograma' })).toBeVisible();
  await expect(navegacao.getByRole('link', { name: 'Cronograma' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Curva S', { exact: true })).toBeVisible();

  await expect(page.getByText('Planejado hoje')).toBeVisible();
  await expect(page.getByText('76,6%', { exact: true })).toBeVisible();
  await expect(page.getByText('47,0%', { exact: true })).toBeVisible();
  const desvio = page.getByText('-29,6 p.p.', { exact: true });
  await expect(desvio).toBeVisible();
  await expect(desvio).toHaveClass(/text-danger/);

  await expect(page.getByText(/Fórmulas provisórias/)).toBeVisible();
  await expect(page.getByText(/1 etapa sem datas previstas ficou fora da curva.*\(1 etapa sem datas\)/)).toBeVisible();

  const legenda = page.getByRole('list', { name: 'Legenda do gráfico' });
  await expect(legenda.getByRole('listitem')).toHaveText(['Planejado', 'Real estimado', 'Hoje']);
  await expect(page.getByRole('img', { name: /^Curva S, de Mar\/26 a Mar\/27/ })).toBeVisible();

  await page.getByRole('tab', { name: 'Tabela' }).click();
  const tabela = page.getByRole('table', { name: 'Avanço planejado e real estimado por data' });
  await expect(tabela.getByRole('row')).toHaveCount(15);
  await expect(tabela.getByText('(hoje)')).toBeVisible();
  await expect(tabela.getByText('n/d')).toHaveCount(3);

  await expect(page.getByRole('region', { name: 'Linha do tempo das etapas' })).toBeVisible();

  expect(chamadas.curva.length).toBeGreaterThan(0);
  expect(chamadas.autorizacoes.every((a) => a === 'Bearer token-sintetico')).toBe(true);
  expect(chamadas.semMock).toEqual([]);
});

test('Master também acessa a Curva S', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/obras/a1/cronograma');
  await expect(page.getByText('Planejado hoje')).toBeVisible();
  expect(chamadas.curva.length).toBeGreaterThan(0);
});

test('erro 500 da Curva S mostra o código do suporte e mantém a linha do tempo', async ({ page }) => {
  await mockApi(page);
  await page.route(`${API}/obras/a1/curva-s`, (route) =>
    route.fulfill({ status: 500, json: { requestId: 'req-e2e-1', message: 'Erro interno' } }),
  );
  await entrarComo(page, 'Admin');

  await page.goto('/admin/obras/a1/cronograma');
  await expect(page.getByText(/Código para o suporte: req-e2e-1/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Linha do tempo das etapas' })).toBeVisible();
});

test('Client é barrado na rota do admin: sem permissão e sem nenhuma chamada de cronograma ou Curva S', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/admin/obras/a1/cronograma');

  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByText('Curva S')).toHaveCount(0);
  await expect(page.getByText('Planejado hoje')).toHaveCount(0);
  expect(chamadas.curva).toEqual([]);
  expect(chamadas.etapas).toBe(0);
});

test('Client vê o cronograma dele sem Curva S e sem chamar /curva-s', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/cliente/obras/a1/cronograma');

  await expect(page.getByRole('heading', { level: 1, name: 'Cronograma' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Linha do tempo das etapas' })).toBeVisible();
  await expect(page.getByText(/curva s/i)).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.getByText('Planejado hoje')).toHaveCount(0);
  await expect(
    page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Gantt editável' }),
  ).toHaveCount(0);
  expect(chamadas.etapas).toBeGreaterThan(0);
  expect(chamadas.curva).toEqual([]);
});

test('deslogado vai ao login sem chamar a API da obra', async ({ page }) => {
  const chamadas = await mockApi(page);

  await page.goto('/admin/obras/a1/cronograma');

  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText('Planejado hoje')).toHaveCount(0);
  expect(chamadas.curva).toEqual([]);
  expect(chamadas.etapas).toBe(0);
});
