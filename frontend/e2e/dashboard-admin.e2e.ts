import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco), com o mock de captura e2e/mocks/dashboard-admin.json.
const API = 'http://localhost:5285';

const mock = JSON.parse(readFileSync(new URL('./mocks/dashboard-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras': unknown;
  'GET /obras/*/dashboard-admin': unknown;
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

async function mockApi(page: Page) {
  const chamadas = { dashboard: [] as string[], autorizacoes: [] as string[], semMock: [] as string[] };
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();
    if (metodo === 'GET' && url.pathname === '/obras') return route.fulfill({ json: mock['GET /obras'] });
    if (metodo === 'GET' && url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });
    if (metodo === 'GET' && /^\/obras\/[^/]+\/dashboard-admin$/.test(url.pathname)) {
      chamadas.dashboard.push(url.pathname);
      chamadas.autorizacoes.push(req.headers().authorization ?? '');
      return route.fulfill({ json: mock['GET /obras/*/dashboard-admin'] });
    }
    chamadas.semMock.push(`${metodo} ${url.pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return chamadas;
}

test('Admin abre o dashboard da obra: KPIs, avisos, série mensal e etapas', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin/obras/a1');

  await expect(page.getByRole('heading', { level: 1, name: 'Residencial Aurora' })).toBeVisible();
  await expect(page.getByText('SPI (prazo)')).toBeVisible();
  await expect(page.getByText('0,91', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('1,25', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Custo real', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/fórmulas provisórias/i)).toBeVisible();
  await expect(page.getByText(/\(1 etapa sem datas\)/)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Custo por categoria' }).getByRole('listitem')).toHaveCount(3);

  await page.getByRole('tab', { name: 'Acumulado' }).click();
  await expect(page.getByRole('tab', { name: 'Acumulado' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('img', { name: /Gráfico de custo real e valor medido por mês/ })).toBeVisible();

  const navegacao = page.getByRole('navigation', { name: 'Navegação principal' });
  await expect(navegacao.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  await expect(navegacao.getByRole('link', { name: 'Comparativo entre obras' })).toBeVisible();

  // O servidor de dev pode repetir a chamada (StrictMode); o que importa é que só existe esse endpoint, na obra da rota.
  expect(chamadas.dashboard.length).toBeGreaterThan(0);
  expect(new Set(chamadas.dashboard)).toEqual(new Set(['/obras/a1/dashboard-admin']));
  expect(chamadas.autorizacoes.every((a) => a === 'Bearer token-sintetico')).toBe(true);
  expect(chamadas.semMock).toEqual([]);
});

test('Client é barrado em /admin/obras/:obraId: sem permissão, sem dados e sem chamada ao dashboard admin', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/admin/obras/a1');

  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByText('SPI (prazo)')).toHaveCount(0);
  await expect(page.getByText('Custo real', { exact: true })).toHaveCount(0);
  expect(chamadas.dashboard).toEqual([]);
});
