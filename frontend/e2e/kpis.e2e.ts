import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Mocks de captura: kpis.json e dashboard-admin.json
// (a tela inicial da obra no admin é o dashboard admin; o clique no menu parte dela).
const API = 'http://localhost:5285';

const lerMock = (arquivo: string) =>
  JSON.parse(readFileSync(new URL(`./mocks/${arquivo}`, import.meta.url), 'utf8')) as Record<string, unknown>;

const kpis = lerMock('kpis.json');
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
  const chamadas = { kpis: [] as string[], autorizacoes: [] as string[], semMock: [] as string[] };
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    const metodo = req.method();
    if (metodo === 'GET' && pathname === '/obras') return route.fulfill({ json: kpis['GET /obras'] });
    if (metodo === 'GET' && pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });
    if (metodo === 'GET' && pathname === '/obras/a1/dashboard-admin') {
      return route.fulfill({ json: dashboard['GET /obras/*/dashboard-admin'] });
    }
    if (metodo === 'GET' && pathname === '/obras/a1/kpis') {
      chamadas.kpis.push(pathname);
      chamadas.autorizacoes.push(req.headers().authorization ?? '');
      return route.fulfill({ json: kpis['GET /obras/*/kpis'] });
    }
    chamadas.semMock.push(`${metodo} ${pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${pathname}` } });
  });
  return chamadas;
}

/** O valor do KPI é o segundo `<p>` do bloco cujo rótulo é `rotulo`. */
const valorDoKpi = (page: Page, rotulo: string) =>
  page.getByText(rotulo, { exact: true }).locator('xpath=..').locator('p').nth(1);

test('Admin abre os KPIs pelo menu da obra e vê SPI, CPI, desvios, avisos, gráfico e tabela', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin/obras/a1');
  await expect(page.getByRole('heading', { level: 1, name: 'Residencial Aurora' })).toBeVisible();

  const navegacao = page.getByRole('navigation', { name: 'Navegação principal' });
  await navegacao.getByRole('link', { name: 'KPIs', exact: true }).click();

  await expect(page).toHaveURL(/\/admin\/obras\/a1\/kpis$/);
  await expect(page.getByRole('heading', { level: 1, name: 'KPIs' })).toBeVisible();
  await expect(navegacao.getByRole('link', { name: 'KPIs', exact: true })).toHaveAttribute('aria-current', 'page');

  // Os 4 KPIs, formatados em pt-BR e com a cor do corte
  const spi = valorDoKpi(page, 'SPI (prazo)');
  await expect(spi).toHaveText('0,79');
  await expect(spi).toHaveClass(/text-danger/);
  await expect(page.getByText('Atrasado', { exact: true })).toBeVisible();
  const cpi = valorDoKpi(page, 'CPI (custo)');
  await expect(cpi).toHaveText('1,04');
  await expect(cpi).toHaveClass(/text-success/);
  await expect(page.getByText('Dentro do orçamento', { exact: true })).toBeVisible();
  const prazo = valorDoKpi(page, 'Desvio de prazo');
  await expect(prazo).toHaveText('+146 dias');
  await expect(prazo).toHaveClass(/text-danger/);
  await expect(page.getByText('atrasado 146 dias', { exact: true })).toBeVisible();
  const custo = valorDoKpi(page, 'Desvio de custo');
  await expect(custo).toHaveText(/^\u2212R\$\s10\.109,70$/);
  await expect(custo).toHaveClass(/text-success/);

  // Linha de apoio
  await expect(valorDoKpi(page, 'Avanço planejado × real')).toHaveText('68,0% × 54,0%');
  await expect(valorDoKpi(page, 'Valor agregado (EV)')).toHaveText(/^R\$\s298\.109,70$/);
  await expect(valorDoKpi(page, 'Custo real (AC)')).toHaveText(/^R\$\s288\.000,00$/);
  await expect(valorDoKpi(page, 'Valor contratado')).toHaveText(/^R\$\s552\.055,00$/);
  await expect(valorDoKpi(page, 'Início e fim previstos')).toHaveText('01/07/2025 – 31/12/2026');
  await expect(valorDoKpi(page, 'Fim projetado')).toHaveText('26/05/2027');

  // Rótulo das fórmulas e aviso do backend
  await expect(page.getByText(/Fórmulas provisórias: SPI = avanço real ÷ planejado/)).toBeVisible();
  await expect(page.getByText('Etapas sem data real de início foram tratadas como não iniciadas.')).toBeVisible();

  // Gráfico: legenda, resumo acessível e nota de estimativa
  const legenda = page.getByRole('list', { name: 'Legenda do gráfico' });
  await expect(legenda.getByRole('listitem')).toHaveText(['SPI', 'CPI', 'Referência 1,00']);
  await expect(
    page.getByRole('img', { name: /Gráfico de SPI e CPI por mês, de Jul\/25 a Mai\/26\. Em Hoje: SPI 0,79, CPI 1,04/ }),
  ).toBeVisible();
  await expect(page.getByText(/o passado é estimado/i)).toBeVisible();

  // Tabela: 12 meses, 7 colunas, ponto de hoje e "n/d" nos nulos
  await page.getByRole('tab', { name: 'Tabela' }).click();
  await expect(page.getByRole('tab', { name: 'Tabela' })).toHaveAttribute('aria-selected', 'true');
  const tabela = page.getByRole('table', { name: /SPI, CPI, avanço e custo por mês/ });
  await expect(tabela.getByRole('row')).toHaveCount(13);
  await expect(tabela.getByRole('columnheader')).toHaveCount(7);
  await expect(tabela.getByRole('row', { name: /Hoje \(20\/04\/2026\)/ })).toBeVisible();
  const janeiro = tabela.getByRole('row', { name: /Janeiro de 2026/ });
  await expect(janeiro.getByRole('cell').nth(3)).toHaveText('n/d');
  const maio = tabela.getByRole('row', { name: /Maio de 2026/ });
  await expect(maio.getByRole('cell').nth(3)).toHaveText('n/d');
  await expect(maio.getByRole('cell').nth(6)).toHaveText('n/d');

  expect(chamadas.kpis.length).toBeGreaterThan(0);
  expect(new Set(chamadas.kpis)).toEqual(new Set(['/obras/a1/kpis']));
  expect(chamadas.autorizacoes.every((a) => a === 'Bearer token-sintetico')).toBe(true);
  expect(chamadas.semMock).toEqual([]);
});

test('Master também acessa os KPIs', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/obras/a1/kpis');

  await expect(valorDoKpi(page, 'SPI (prazo)')).toHaveText('0,79');
  expect(chamadas.kpis.length).toBeGreaterThan(0);
  expect(chamadas.semMock).toEqual([]);
});

test('erro 500 mostra o código do suporte e "Tentar novamente"', async ({ page }) => {
  await mockApi(page);
  await page.route(`${API}/obras/a1/kpis`, (route) =>
    route.fulfill({ status: 500, json: { requestId: 'req-e2e-kpis', message: 'Erro interno' } }),
  );
  await entrarComo(page, 'Admin');

  await page.goto('/admin/obras/a1/kpis');

  await expect(page.getByText(/Código para o suporte: req-e2e-kpis/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
  await expect(page.getByText('Custo real (AC)', { exact: true })).toHaveCount(0);
});

test('Client é barrado na rota do admin: sem permissão, sem custo real e sem chamada a /kpis', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/admin/obras/a1/kpis');

  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByText('Custo real (AC)', { exact: true })).toHaveCount(0);
  await expect(page.getByText('SPI (prazo)', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'KPIs', exact: true })).toHaveCount(0);
  expect(chamadas.kpis).toEqual([]);
});

test('deslogado vai ao login sem chamar a API da obra', async ({ page }) => {
  const chamadas = await mockApi(page);

  await page.goto('/admin/obras/a1/kpis');

  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText('Custo real (AC)', { exact: true })).toHaveCount(0);
  expect(chamadas.kpis).toEqual([]);
});
