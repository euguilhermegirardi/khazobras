import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Os 15 primeiros registros vêm do mock de captura
// (e2e/mocks/historico.json) e mais 32 sintéticos completam 47 (3 páginas de 20), para provar que o mock segue o contrato
// de backend/docs/API.md (Módulo Auditoria).
const API = 'http://localhost:5285';

interface Registro {
  id: string;
  userId: string | null;
  usuarioNome: string | null;
  usuarioEmail: string | null;
  acao: string;
  entidade: string;
  entidadeId: string | null;
  detalhes: unknown;
  createdAt: string;
}

const mock = JSON.parse(readFileSync(new URL('./mocks/historico.json', import.meta.url), 'utf8')) as {
  'GET /auditoria': { items: Registro[] };
  'GET /auditoria/opcoes': { acoes: string[]; entidades: string[] };
};
const hub = JSON.parse(readFileSync(new URL('./mocks/hub-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras': unknown;
};

const extras: Registro[] = Array.from({ length: 32 }, (_, i) => ({
  id: `c0000000-0000-0000-0000-${String(500 + i).padStart(12, '0')}`,
  userId: 'a0000000-0000-0000-0000-000000000009',
  usuarioNome: 'Carlos Extra',
  usuarioEmail: 'carlos.extra@example.com',
  acao: 'obra_criada',
  entidade: 'obra',
  entidadeId: `b0000000-0000-0000-0000-${String(500 + i).padStart(12, '0')}`,
  detalhes: null,
  createdAt: new Date(Date.UTC(2026, 6, 30, 12, 0, 0) - i * 3600_000).toISOString().replace('.000Z', 'Z'),
}));
const REGISTROS: Registro[] = [...mock['GET /auditoria'].items, ...extras];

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
  /** Chamadas a /auditoria* (lista e opções). */
  auditoria: number;
  consultas: string[];
  autorizacoes: string[];
  escritas: string[];
  semMock: string[];
}

async function mockApi(page: Page) {
  const chamadas: Chamadas = { auditoria: 0, consultas: [], autorizacoes: [], escritas: [], semMock: [] };

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();

    if (metodo === 'GET' && url.pathname === '/obras') return route.fulfill({ json: hub['GET /obras'] });
    if (metodo === 'GET' && url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });

    if (url.pathname.startsWith('/auditoria')) {
      chamadas.auditoria += 1;
      chamadas.autorizacoes.push(req.headers().authorization ?? '');
      if (metodo !== 'GET') {
        chamadas.escritas.push(`${metodo} ${url.pathname}`);
        return route.fulfill({ status: 405, json: {} });
      }
    }

    if (metodo === 'GET' && url.pathname === '/auditoria/opcoes') {
      return route.fulfill({ json: mock['GET /auditoria/opcoes'] });
    }
    if (metodo === 'GET' && url.pathname === '/auditoria') {
      chamadas.consultas.push(url.search);
      const p = url.searchParams;
      const pageIndex = Number(p.get('pageIndex') ?? '0');
      const pageSize = Number(p.get('pageSize') ?? '20');
      const acao = p.get('acao') ?? '';
      const entidade = p.get('entidade') ?? '';
      const de = p.get('de') ?? '';
      const ate = p.get('ate') ?? '';
      const busca = (p.get('busca') ?? '').trim().toLowerCase();
      const filtrada = REGISTROS.filter((r) => !acao || r.acao === acao)
        .filter((r) => !entidade || r.entidade === entidade)
        .filter((r) => !de || r.createdAt.slice(0, 10) >= de)
        .filter((r) => !ate || r.createdAt.slice(0, 10) <= ate)
        .filter(
          (r) =>
            !busca ||
            [r.acao, r.entidade, r.usuarioNome ?? '', r.usuarioEmail ?? ''].some((t) =>
              t.toLowerCase().includes(busca),
            ),
        );
      return route.fulfill({
        json: {
          totalItems: filtrada.length,
          pageIndex,
          pageSize,
          items: filtrada.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize),
        },
      });
    }
    chamadas.semMock.push(`${metodo} ${url.pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return chamadas;
}

const linhas = (page: Page) => page.locator('tbody tr');

test('Master abre o Histórico pelo menu, filtra, pagina 47 registros e abre os detalhes', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin');
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Histórico' }).click();
  await expect(page).toHaveURL('/admin/historico');
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeVisible();

  // Primeira página: 20 de 47, pageIndex base zero e pageSize 20, Bearer enviado
  await expect(linhas(page)).toHaveCount(20);
  await expect(page.getByText('47 registros')).toBeVisible();
  await expect(page.getByText('Página 1 de 3')).toBeVisible();
  expect(chamadas.consultas[0]).toBe('?pageIndex=0&pageSize=20');
  expect(chamadas.autorizacoes.every((a) => a === 'Bearer token-sintetico')).toBe(true);
  await expect(linhas(page).first()).toContainText('Maria Souza');
  await expect(linhas(page).first()).toContainText('Contrato criado');
  await expect(linhas(page).nth(1)).toContainText('Sistema');
  await expect(linhas(page).nth(2)).toContainText('Usuário removido');
  await expect(linhas(page).nth(3)).toContainText('backup_executado');

  // Paginar até o fim
  await page.getByRole('button', { name: 'Próxima' }).click();
  await expect(page.getByText('Página 2 de 3')).toBeVisible();
  await expect(linhas(page)).toHaveCount(20);
  expect(chamadas.consultas[chamadas.consultas.length - 1]).toBe('?pageIndex=1&pageSize=20');
  await page.getByRole('button', { name: 'Próxima' }).click();
  await expect(page.getByText('Página 3 de 3')).toBeVisible();
  await expect(linhas(page)).toHaveCount(7);
  await expect(page.getByRole('button', { name: 'Próxima' })).toBeDisabled();
  await page.getByRole('button', { name: 'Anterior' }).click();
  await expect(page.getByText('Página 2 de 3')).toBeVisible();

  // Filtro volta à página 0: ação pelo rótulo em português, valor = código
  await page.getByLabel('Ação', { exact: true }).selectOption({ label: 'Contrato criado' });
  await expect(page.getByText('1 registro', { exact: true })).toBeVisible();
  expect(chamadas.consultas[chamadas.consultas.length - 1]).toBe('?pageIndex=0&pageSize=20&acao=contrato_criado');
  await expect(linhas(page)).toHaveCount(1);

  // Detalhes: valor em R$, "***" nunca aparece, foco volta ao botão
  const gatilho = linhas(page)
    .first()
    .getByRole('button', { name: /^Ver detalhes: / });
  await gatilho.click();
  const dialogo = page.getByRole('dialog', { name: 'Detalhes do registro' });
  await expect(dialogo).toContainText('R$ 150.000,50');
  await expect(dialogo).toContainText('CT-01');
  await page.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  await expect(gatilho).toBeFocused();

  // Limpar filtros e buscar por autor (debounce) + período inválido
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.getByText('47 registros')).toBeVisible();
  await page.getByLabel('Buscar', { exact: true }).fill('Ana Lima');
  await expect(linhas(page)).toHaveCount(3); // Ana Lima tem 3 registros no mock
  await expect(page.getByText('3 registros')).toBeVisible();
  expect(chamadas.consultas[chamadas.consultas.length - 1]).toBe('?pageIndex=0&pageSize=20&busca=Ana+Lima');
  await page.getByRole('button', { name: 'Limpar filtros' }).click();

  const antes = chamadas.consultas.length;
  await page.getByLabel('De', { exact: true }).fill('2026-12-10');
  await page.getByLabel('Até', { exact: true }).fill('2026-12-01');
  await expect(page.getByText('A data final não pode ser anterior à inicial.')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  expect(chamadas.consultas.some((c) => c.includes('ate=2026-12-01'))).toBe(false);
  expect(chamadas.consultas.length).toBe(antes + 1); // só o `de` sozinho foi consultado
  await expect(page.getByText(/O período usa o dia em UTC/)).toBeVisible();

  expect(chamadas.escritas).toEqual([]);
  expect(chamadas.semMock).toEqual([]);
});

test('Master: o item Histórico é o último do bloco da empresa, depois de Administração', async ({ page }) => {
  await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/historico');
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeVisible();
  const hrefs = await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
  const empresa = hrefs.filter((h) =>
    ['/admin/fornecedores', '/admin/pipeline', '/admin/usuarios', '/admin/administracao', '/admin/historico'].includes(
      h,
    ),
  );
  expect(empresa).toEqual([
    '/admin/fornecedores',
    '/admin/pipeline',
    '/admin/usuarios',
    '/admin/administracao',
    '/admin/historico',
  ]);
});

test('Admin e Client são barrados em /admin/historico sem nenhuma chamada à auditoria; deslogado vai ao login', async ({
  browser,
  baseURL,
}) => {
  for (const papel of ['Admin', 'Client'] as const) {
    const contexto = await browser.newContext({ baseURL });
    const nova = await contexto.newPage();
    const chamadas = await mockApi(nova);
    await entrarComo(nova, papel);

    await nova.goto('/admin/historico');
    await expect(nova.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
    await expect(nova.getByRole('table')).toHaveCount(0);
    await expect(nova.getByRole('link', { name: 'Histórico' })).toHaveCount(0);
    await expect(nova.getByText('Maria Souza')).toHaveCount(0);
    expect(chamadas.auditoria).toBe(0);
    await contexto.close();
  }

  const limpo = await browser.newContext({ baseURL });
  const paginaLimpa = await limpo.newPage();
  const chamadasLimpo = await mockApi(paginaLimpa);
  await paginaLimpa.goto('/admin/historico');
  await expect(paginaLimpa.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  expect(chamadasLimpo.auditoria).toBe(0);
  await limpo.close();
});
