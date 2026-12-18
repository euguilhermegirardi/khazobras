import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco), com o mock de captura e2e/mocks/comparativo.json.
const API = 'http://localhost:5285';

interface Linha {
  obraId: string;
  nome: string;
  status: string;
}
const mock = JSON.parse(readFileSync(new URL('./mocks/comparativo.json', import.meta.url), 'utf8')) as {
  'GET /dashboard/comparativo': { items: Linha[]; [chave: string]: unknown };
};
const hub = JSON.parse(readFileSync(new URL('./mocks/hub-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras': unknown;
};
const resposta = mock['GET /dashboard/comparativo'];

const STATUS_REQUEST: Record<string, string> = {
  em_andamento: 'EmAndamento',
  concluida: 'Concluida',
  pausada: 'Pausada',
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
  const chamadas = { consultas: [] as string[], autorizacoes: [] as string[], semMock: [] as string[] };
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();
    if (metodo === 'GET' && url.pathname === '/obras') return route.fulfill({ json: hub['GET /obras'] });
    if (metodo === 'GET' && url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });
    if (metodo === 'GET' && url.pathname === '/dashboard/comparativo') {
      chamadas.consultas.push(url.search);
      chamadas.autorizacoes.push(req.headers().authorization ?? '');
      const status = STATUS_REQUEST[url.searchParams.get('status') ?? ''];
      const busca = (url.searchParams.get('busca') ?? '').toLowerCase();
      const items = resposta.items
        .filter((o) => !status || o.status === status)
        .filter((o) => !busca || o.nome.toLowerCase().includes(busca));
      return route.fulfill({ json: { ...resposta, items } });
    }
    chamadas.semMock.push(`${metodo} ${url.pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return chamadas;
}

test('Master abre o comparativo pelo menu, filtra por status e busca, limpa e navega ao dashboard da obra', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin');
  await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link', { name: 'Comparativo entre obras' })
    .click();
  await expect(page).toHaveURL('/admin/comparativo');
  await expect(page.getByRole('heading', { level: 1, name: 'Comparativo entre obras' })).toBeVisible();

  const linhas = page.locator('tbody tr');
  await expect(linhas).toHaveCount(4);
  expect(chamadas.consultas[0]).toBe('');
  expect(chamadas.autorizacoes.every((a) => a === 'Bearer token-sintetico')).toBe(true);
  await expect(page.getByText(/fórmulas provisórias/i)).toBeVisible();
  await expect(linhas.nth(3)).toContainText('n/d');

  // Status vai em snake_case
  await page.getByLabel('Status', { exact: true }).selectOption('pausada');
  await expect(linhas).toHaveCount(1);
  await expect(linhas.first()).toContainText('Sobrado Bela Vista');
  expect(chamadas.consultas[chamadas.consultas.length - 1]).toBe('?status=pausada');

  // Sem resultado: mensagem e limpar filtros
  await page.getByLabel('Buscar', { exact: true }).fill('inexistente');
  await expect(page.getByText('Nenhuma obra com esses filtros')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(linhas).toHaveCount(4);

  // Busca (com atraso) e link para o dashboard da obra
  await page.getByLabel('Buscar', { exact: true }).fill('Aurora');
  await expect(linhas).toHaveCount(1);
  expect(chamadas.consultas[chamadas.consultas.length - 1]).toBe('?busca=Aurora');
  await linhas.first().getByRole('link', { name: 'Abrir dashboard de Residencial Aurora' }).click();
  await expect(page).toHaveURL('/admin/obras/a1');

  expect(chamadas.semMock.filter((c) => !c.endsWith('/dashboard-admin'))).toEqual([]);
});

test('Client é barrado em /admin/comparativo: sem permissão, sem item no menu e sem chamada', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/admin/comparativo');

  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Comparativo entre obras' })).toHaveCount(0);
  expect(chamadas.consultas).toEqual([]);
});
