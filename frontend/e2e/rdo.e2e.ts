import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Parte dos dados vem dos mocks de captura
// (e2e/mocks/rdo.json e hub-admin.json), para provar que eles seguem o contrato de backend/docs/API.md.
const API = 'http://localhost:5285';
const OBRA = 'a1';
const BASE = `/obras/${OBRA}/rdo`;

const dashboardAdmin = JSON.parse(readFileSync(new URL('./mocks/dashboard-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras/*/dashboard-admin': unknown;
};

interface Resumo {
  id: string;
  data: string;
  climaManha: string;
  climaTarde: string;
  condicaoTrabalho: string;
  totalPessoas: number;
  servicosExecutados: string;
  temOcorrencias: boolean;
}

const mock = JSON.parse(readFileSync(new URL('./mocks/rdo.json', import.meta.url), 'utf8')) as {
  'GET /obras/a1/rdo': { items: Resumo[] };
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
  /** Chamadas a RDO (lista, detalhe, escrita). */
  rdo: number;
  posts: { auth: string; body: Record<string, unknown> }[];
  semMock: string[];
}

/** API em memória do RDO (rotas aninhadas na obra): GET lista (data DESC), POST 201. */
async function mockApi(page: Page) {
  let lista: Resumo[] = mock['GET /obras/a1/rdo'].items.map((r) => ({ ...r }));
  const chamadas: Chamadas = { rdo: 0, posts: [], semMock: [] };

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();

    if (metodo === 'GET' && url.pathname === '/obras') return route.fulfill({ json: hub['GET /obras'] });
    if (metodo === 'GET' && url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });

    if (metodo === 'GET' && url.pathname === BASE) {
      chamadas.rdo += 1;
      const ordenada = [...lista].sort((a, b) => b.data.localeCompare(a.data));
      return route.fulfill({ json: { totalItems: ordenada.length, pageIndex: 0, pageSize: 20, items: ordenada } });
    }
    if (metodo === 'POST' && url.pathname === BASE) {
      chamadas.rdo += 1;
      const body = req.postDataJSON() as Record<string, unknown> & { equipe: { quantidade: number }[] };
      chamadas.posts.push({ auth: req.headers().authorization ?? '', body });
      const pascal: Record<string, string> = {
        sol: 'Sol',
        nublado: 'Nublado',
        chuva: 'Chuva',
        chuva_forte: 'ChuvaForte',
      };
      const condicao: Record<string, string> = { normal: 'Normal', parcial: 'Parcial', paralisado: 'Paralisado' };
      const novo: Resumo = {
        id: '60000000-0000-0000-0000-0000000000aa',
        data: String(body.data),
        climaManha: pascal[String(body.climaManha)] ?? '',
        climaTarde: pascal[String(body.climaTarde)] ?? '',
        condicaoTrabalho: condicao[String(body.condicaoTrabalho)] ?? '',
        totalPessoas: body.equipe.reduce((total, e) => total + e.quantidade, 0),
        servicosExecutados: String(body.servicosExecutados),
        temOcorrencias: Boolean(body.ocorrencias),
      };
      lista = [...lista, novo];
      return route.fulfill({
        status: 201,
        json: { ...novo, obraId: OBRA, equipe: body.equipe, ocorrencias: body.ocorrencias ?? null },
        headers: { Location: `${BASE}/${novo.id}` },
      });
    }
    // A página inicial da obra (admin) é o dashboard; o teste passa por ela antes de abrir o menu.
    if (metodo === 'GET' && url.pathname === `/obras/${OBRA}/dashboard-admin`) {
      return route.fulfill({ json: dashboardAdmin['GET /obras/*/dashboard-admin'] });
    }
    chamadas.semMock.push(`${metodo} ${url.pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return chamadas;
}

test('Admin abre a obra, entra em RDO pelo menu, vê a lista, registra um RDO com equipe e o vê na lista', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin');
  await page.getByRole('link', { name: /Residencial Aurora/ }).click();
  await expect(page).toHaveURL(`/admin/obras/${OBRA}`);
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'RDO' }).click();
  await expect(page).toHaveURL(`/admin/obras/${OBRA}/rdo`);
  await expect(page.getByRole('heading', { level: 1, name: 'RDO — diário de obra' })).toBeVisible();

  // Lista do mock: 5 RDOs, data mais nova primeiro; o 3º é a obra paralisada
  await expect(page.getByRole('row')).toHaveCount(6);
  await expect(page.getByRole('row').nth(1)).toContainText('18/12/2026');
  await expect(page.getByRole('row').nth(3)).toContainText('Paralisado');
  await expect(page.getByRole('row').nth(2)).not.toContainText('Com ocorrências');
  await expect(page.getByRole('row').nth(1)).toContainText('Com ocorrências');
  await expect(page.getByText('5 RDOs')).toBeVisible();

  // Registrar
  await page.getByRole('button', { name: 'Novo RDO' }).click();
  const novo = page.getByRole('dialog', { name: 'Novo RDO' });
  await novo.getByLabel('Data').fill('2026-01-05');
  await novo.getByLabel('Condição de trabalho').selectOption('normal');
  await novo.getByLabel('Clima da manhã').selectOption('sol');
  await novo.getByLabel('Clima da tarde').selectOption('nublado');
  await novo.getByRole('button', { name: 'Adicionar função' }).click();
  await novo.getByLabel('Função da linha 1').fill('Pedreiro');
  await novo.getByLabel('Quantidade da linha 1').fill('4');
  await novo.getByRole('button', { name: 'Adicionar função' }).click();
  await novo.getByLabel('Função da linha 2').fill('Servente');
  await novo.getByLabel('Quantidade da linha 2').fill('2');
  await expect(novo.getByText('Total de pessoas:').locator('xpath=following-sibling::strong[1]')).toHaveText('6');
  await novo.getByLabel('Serviços executados').fill('Início da alvenaria do bloco C.');
  await novo.getByRole('button', { name: 'Registrar RDO' }).click();

  await expect(novo).toHaveCount(0);
  await expect(page.getByText('RDO registrado.')).toBeVisible();
  expect(chamadas.posts).toHaveLength(1);
  expect(chamadas.posts[0]?.auth).toBe('Bearer token-sintetico');
  expect(chamadas.posts[0]?.body).toEqual({
    data: '2026-01-05',
    climaManha: 'sol',
    climaTarde: 'nublado',
    condicaoTrabalho: 'normal',
    equipe: [
      { funcao: 'Pedreiro', quantidade: 4 },
      { funcao: 'Servente', quantidade: 2 },
    ],
    servicosExecutados: 'Início da alvenaria do bloco C.',
    ocorrencias: null,
    observacoes: null,
  });
  await expect(page.getByRole('row')).toHaveCount(7);
  await expect(page.getByRole('row').filter({ hasText: '05/01/2026' })).toContainText(
    'Início da alvenaria do bloco C.',
  );
  await expect(page.getByRole('row').filter({ hasText: '05/01/2026' })).toContainText('6');
  await expect(page.getByRole('button', { name: 'Novo RDO' })).toBeFocused();
  expect(chamadas.semMock).toEqual([]);
});

test('Master também acessa; RDO fica entre "Gantt editável" e "Medições" no bloco da obra', async ({ page }) => {
  await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto(`/admin/obras/${OBRA}/rdo`);
  await expect(page.getByRole('heading', { level: 1, name: 'RDO — diário de obra' })).toBeVisible();
  const hrefs = await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
  const daObra = hrefs.filter((h) => h.startsWith(`/admin/obras/${OBRA}`));
  expect(daObra).toHaveLength(16);
  const i = daObra.indexOf(`/admin/obras/${OBRA}/rdo`);
  expect(daObra[i - 1]).toBe(`/admin/obras/${OBRA}/gantt`);
  expect(daObra[i + 1]).toBe(`/admin/obras/${OBRA}/medicoes`);
});

test('Cliente é barrado em /admin/obras/:id/rdo sem nenhuma chamada a RDO; deslogado vai ao login', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto(`/admin/obras/${OBRA}/rdo`);
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText('Concretagem da laje do 2º pavimento', { exact: false })).toHaveCount(0);
  expect(chamadas.rdo).toBe(0);

  const limpo = await page.context().newPage();
  const chamadasLimpo = await mockApi(limpo);
  await limpo.goto(`/admin/obras/${OBRA}/rdo`);
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  expect(chamadasLimpo.rdo).toBe(0);
});
