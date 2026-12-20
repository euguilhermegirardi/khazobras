import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Mocks de captura: rentabilidade.json e dashboard-admin.json
// (a tela inicial da obra no admin é o dashboard admin; o clique no menu parte dela).
const API = 'http://localhost:5285';

const lerMock = (arquivo: string) =>
  JSON.parse(readFileSync(new URL(`./mocks/${arquivo}`, import.meta.url), 'utf8')) as Record<string, unknown>;

const rentabilidade = lerMock('rentabilidade.json');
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
  const chamadas = { rentabilidade: [] as string[], autorizacoes: [] as string[], semMock: [] as string[] };
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    const metodo = req.method();
    if (metodo === 'GET' && pathname === '/obras') return route.fulfill({ json: rentabilidade['GET /obras'] });
    if (metodo === 'GET' && pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });
    if (metodo === 'GET' && pathname === '/obras/a1/dashboard-admin') {
      return route.fulfill({ json: dashboard['GET /obras/*/dashboard-admin'] });
    }
    if (metodo === 'GET' && pathname === '/obras/a1/rentabilidade') {
      chamadas.rentabilidade.push(pathname);
      chamadas.autorizacoes.push(req.headers().authorization ?? '');
      return route.fulfill({ json: rentabilidade['GET /obras/*/rentabilidade'] });
    }
    chamadas.semMock.push(`${metodo} ${pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${pathname}` } });
  });
  return chamadas;
}

/** O valor do KPI é o segundo `<p>` do bloco cujo rótulo é `rotulo`. */
const valorDoKpi = (page: Page, rotulo: string) =>
  page.getByText(rotulo, { exact: true }).locator('xpath=..').locator('p').nth(1);

test('Admin abre a Rentabilidade pelo menu da obra e vê KPIs, avisos, gráfico, tabela, categorias e projeção', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin/obras/a1');
  await expect(page.getByRole('heading', { level: 1, name: 'Residencial Aurora' })).toBeVisible();

  const navegacao = page.getByRole('navigation', { name: 'Navegação principal' });
  await navegacao.getByRole('link', { name: 'Rentabilidade' }).click();

  await expect(page).toHaveURL(/\/admin\/obras\/a1\/rentabilidade$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Rentabilidade' })).toBeVisible();
  await expect(navegacao.getByRole('link', { name: 'Rentabilidade' })).toHaveAttribute('aria-current', 'page');

  // KPIs formatados em pt-BR
  await expect(valorDoKpi(page, 'Receita medida')).toHaveText(/^R\$\s322\.300,00$/);
  await expect(valorDoKpi(page, 'Custo real')).toHaveText(/^R\$\s288\.000,00$/);
  await expect(valorDoKpi(page, 'Margem')).toHaveText(/^R\$\s34\.300,00$/);
  await expect(valorDoKpi(page, 'Margem')).toHaveClass(/text-success/);
  await expect(page.getByText('10,6% da receita medida')).toBeVisible();
  await expect(valorDoKpi(page, 'Saldo a medir')).toHaveText(/^R\$\s229\.755,00$/);
  await expect(valorDoKpi(page, 'Recebido')).toHaveText(/^R\$\s250\.000,00$/);
  const caixa = valorDoKpi(page, 'Margem de caixa');
  await expect(caixa).toHaveText(/^-R\$\s38\.000,00$/);
  await expect(caixa).toHaveClass(/text-danger/);

  // Rótulo das fórmulas e aviso do backend
  await expect(page.getByText(/Fórmulas provisórias: margem e projeção ainda não foram confirmadas/)).toBeVisible();
  await expect(page.getByText(/Projeção calculada com o ritmo de custo até agora/)).toBeVisible();

  // Gráfico mensal e acumulado
  const legenda = page.getByRole('list', { name: 'Legenda do gráfico' });
  await expect(legenda.getByRole('listitem')).toHaveText(['Receita medida', 'Custo real']);
  await expect(
    page.getByRole('img', { name: /Gráfico de receita medida e custo real por mês, de Jul\/25 a Abr\/26/ }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Acumulado' }).click();
  await expect(page.getByRole('tab', { name: 'Acumulado' })).toHaveAttribute('aria-selected', 'true');
  await expect(legenda.getByRole('listitem')).toHaveText(['Receita medida', 'Custo real', 'Margem acumulada']);

  // Tabela: 10 meses, 7 colunas, margem negativa em vermelho
  await page.getByRole('tab', { name: 'Tabela' }).click();
  const tabela = page.getByRole('table', { name: 'Receita medida, custo real e margem por mês' });
  await expect(tabela.getByRole('row')).toHaveCount(11);
  await expect(tabela.getByRole('columnheader')).toHaveCount(7);
  const julho = tabela.getByRole('row', { name: /Julho de 2025/ });
  await expect(julho.getByRole('cell').nth(3)).toHaveText(/^-R\$\s15\.000,00$/);
  await expect(julho.getByRole('cell').nth(3)).toHaveClass(/text-danger/);

  // Categorias e projeção
  const categorias = page.getByRole('list', { name: 'Custo por categoria' });
  await expect(categorias.getByRole('listitem')).toHaveCount(3);
  await expect(categorias.getByRole('progressbar')).toHaveCount(3);
  await expect(page.getByText('Projeção no término', { exact: true })).toBeVisible();
  await expect(page.getByText('58,5%', { exact: true })).toBeVisible();

  expect(chamadas.rentabilidade.length).toBeGreaterThan(0);
  expect(new Set(chamadas.rentabilidade)).toEqual(new Set(['/obras/a1/rentabilidade']));
  expect(chamadas.autorizacoes.every((a) => a === 'Bearer token-sintetico')).toBe(true);
  expect(chamadas.semMock).toEqual([]);
});

test('Master também acessa a Rentabilidade', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/obras/a1/rentabilidade');

  await expect(valorDoKpi(page, 'Custo real')).toHaveText(/^R\$\s288\.000,00$/);
  expect(chamadas.rentabilidade.length).toBeGreaterThan(0);
  expect(chamadas.semMock).toEqual([]);
});

test('erro 500 mostra o código do suporte e "Tentar novamente"', async ({ page }) => {
  await mockApi(page);
  await page.route(`${API}/obras/a1/rentabilidade`, (route) =>
    route.fulfill({ status: 500, json: { requestId: 'req-e2e-rent', message: 'Erro interno' } }),
  );
  await entrarComo(page, 'Admin');

  await page.goto('/admin/obras/a1/rentabilidade');

  await expect(page.getByText(/Código para o suporte: req-e2e-rent/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
  await expect(page.getByText('Custo real', { exact: true })).toHaveCount(0);
});

test('Client é barrado na rota do admin: sem permissão, sem dados de custo e sem chamada a /rentabilidade', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/admin/obras/a1/rentabilidade');

  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByText('Custo real', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Margem', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Rentabilidade' })).toHaveCount(0);
  expect(chamadas.rentabilidade).toEqual([]);
});

test('deslogado vai ao login sem chamar a API da obra', async ({ page }) => {
  const chamadas = await mockApi(page);

  await page.goto('/admin/obras/a1/rentabilidade');

  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText('Custo real', { exact: true })).toHaveCount(0);
  expect(chamadas.rentabilidade).toEqual([]);
});
