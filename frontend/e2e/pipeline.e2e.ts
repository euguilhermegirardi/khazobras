import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Os dados vêm do mock de captura (e2e/mocks/pipeline.json e
// hub-admin.json), para provar que ele segue o contrato de backend/docs/API.md (Módulo Pipeline).
const API = 'http://localhost:5285';

interface Oportunidade {
  id: string;
  nomeClientePotencial: string;
  valorEstimado: number | null;
  probabilidade: number | null;
  etapaFunil: string;
  createdAt: string;
  updatedAt: string;
}

const mock = JSON.parse(readFileSync(new URL('./mocks/pipeline.json', import.meta.url), 'utf8')) as {
  'GET /pipeline': Oportunidade[];
};
const hub = JSON.parse(readFileSync(new URL('./mocks/hub-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras': unknown;
};

const ETAPAS: Record<string, string> = {
  lead: 'Lead',
  contato: 'Contato',
  proposta: 'Proposta',
  negociacao: 'Negociacao',
  ganho: 'Ganho',
  perdido: 'Perdido',
};
const ID_SILVA = '70000000-0000-0000-0000-000000000010';
const ID_PADARIA = '70000000-0000-0000-0000-000000000005';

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
  /** Chamadas a /pipeline. */
  pipeline: number;
  consultas: string[];
  criados: { auth: string; body: Record<string, unknown> }[];
  puts: { id: string; body: Record<string, unknown> }[];
  deletes: string[];
  semMock: string[];
}

/** API em memória de Pipeline com as regras do backend (PUT = substituição completa, etapa em PascalCase na resposta). */
async function mockApi(page: Page) {
  let lista: Oportunidade[] = mock['GET /pipeline'].map((o) => ({ ...o }));
  const chamadas: Chamadas = { pipeline: 0, consultas: [], criados: [], puts: [], deletes: [], semMock: [] };

  const montar = (base: Oportunidade, body: Record<string, unknown>, updatedAt: string): Oportunidade => ({
    ...base,
    nomeClientePotencial: String(body.nomeClientePotencial),
    valorEstimado: typeof body.valorEstimado === 'number' ? body.valorEstimado : null,
    probabilidade: typeof body.probabilidade === 'number' ? body.probabilidade : null,
    etapaFunil: ETAPAS[String(body.etapaFunil)] ?? '',
    updatedAt,
  });

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();

    if (metodo === 'GET' && url.pathname === '/obras') return route.fulfill({ json: hub['GET /obras'] });
    if (metodo === 'GET' && url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });

    if (url.pathname.startsWith('/pipeline')) chamadas.pipeline += 1;

    if (metodo === 'GET' && url.pathname === '/pipeline') {
      chamadas.consultas.push(url.search);
      const busca = (url.searchParams.get('busca') ?? '').toLowerCase();
      const etapa = url.searchParams.get('etapa') ?? '';
      if (etapa !== '' && !(etapa in ETAPAS)) return route.fulfill({ status: 400, json: { status: 400 } });
      return route.fulfill({
        json: lista
          .filter((o) => !busca || o.nomeClientePotencial.toLowerCase().includes(busca))
          .filter((o) => !etapa || o.etapaFunil === ETAPAS[etapa]),
      });
    }
    if (metodo === 'POST' && url.pathname === '/pipeline') {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.criados.push({ auth: req.headers().authorization ?? '', body });
      const base: Oportunidade = {
        id: '70000000-0000-0000-0000-0000000000aa',
        nomeClientePotencial: '',
        valorEstimado: null,
        probabilidade: null,
        etapaFunil: '',
        createdAt: '2026-12-16T12:00:00Z',
        updatedAt: '2026-12-16T12:00:00Z',
      };
      const nova = montar(base, body, '2026-12-16T12:00:00Z');
      lista = [nova, ...lista];
      return route.fulfill({ status: 201, json: nova, headers: { Location: `/pipeline/${nova.id}` } });
    }
    const id = /^\/pipeline\/([^/]+)$/.exec(url.pathname)?.[1];
    if (id && metodo === 'PUT') {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.puts.push({ id, body });
      const alvo = lista.find((o) => o.id === id);
      if (!alvo) return route.fulfill({ status: 404, json: {} });
      const nova = montar(alvo, body, '2026-12-16T13:00:00Z');
      lista = lista.map((o) => (o.id === id ? nova : o));
      return route.fulfill({ json: nova });
    }
    if (id && metodo === 'DELETE') {
      chamadas.deletes.push(id);
      if (!lista.some((o) => o.id === id)) return route.fulfill({ status: 404, json: {} });
      lista = lista.filter((o) => o.id !== id);
      return route.fulfill({ status: 204 });
    }
    chamadas.semMock.push(`${metodo} ${url.pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return chamadas;
}

const linha = (page: Page, nome: string) => page.getByRole('row').filter({ hasText: nome });
const etapaDe = (page: Page, nome: string) => page.getByLabel(`Etapa de ${nome}`);
const kpi = (page: Page, rotulo: string) =>
  page.getByText(rotulo, { exact: true }).locator('xpath=following-sibling::p[1]');

test('Admin abre Pipeline pelo menu, cria, move de etapa, edita, filtra e remove', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin');
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Pipeline' }).click();
  await expect(page).toHaveURL('/admin/pipeline');
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible();

  // Lista do mock: 10 oportunidades; indicadores da lista inteira (6 em aberto, 2 ganhas)
  await expect(page.getByRole('row')).toHaveCount(11);
  await expect(kpi(page, 'Oportunidades em aberto')).toHaveText('6');
  await expect(kpi(page, 'Ganhas')).toHaveText('2');
  await expect(kpi(page, 'Valor em aberto')).toContainText('1.000.002.940.000,49');
  await expect(linha(page, 'Reforma Silva')).toContainText('150.000,50');
  await expect(linha(page, 'Reforma Silva')).toContainText('60%');
  await expect(linha(page, 'Casa de praia Ferreira').getByRole('cell').nth(2)).toHaveText('—');
  await expect(linha(page, 'Galpão Logística Norte')).toContainText('999.999.999.999,99');
  await expect(etapaDe(page, 'Reforma Silva')).toHaveValue('proposta');
  await expect(etapaDe(page, 'Loja de móveis Bom Gosto')).toHaveValue('Em análise');

  // Criar
  await page.getByRole('button', { name: 'Adicionar oportunidade', exact: true }).click();
  const novo = page.getByRole('dialog', { name: 'Adicionar oportunidade' });
  await novo.getByLabel('Cliente potencial').fill('Reforma Souza');
  await novo.getByLabel('Valor estimado (R$)').fill('200000,75');
  await novo.getByLabel('Probabilidade (%)').fill('40');
  await novo.getByLabel('Etapa').selectOption('contato');
  await novo.getByRole('button', { name: 'Adicionar oportunidade' }).click();
  await expect(novo).toHaveCount(0);
  await expect(page.getByText('Oportunidade adicionada.')).toBeVisible();
  expect(chamadas.criados).toHaveLength(1);
  expect(chamadas.criados[0]?.auth).toBe('Bearer token-sintetico');
  expect(chamadas.criados[0]?.body).toEqual({
    nomeClientePotencial: 'Reforma Souza',
    valorEstimado: 200000.75,
    probabilidade: 40,
    etapaFunil: 'contato',
  });
  await expect(page.getByRole('row').nth(1)).toContainText('Reforma Souza');
  await expect(kpi(page, 'Oportunidades em aberto')).toHaveText('7');
  await expect(page.getByRole('button', { name: 'Adicionar oportunidade', exact: true })).toBeFocused();

  // Mover (PUT reenvia nome, valor e probabilidade atuais)
  await etapaDe(page, 'Reforma Silva').selectOption('ganho');
  await expect(page.getByText('Oportunidade movida.')).toBeVisible();
  expect(chamadas.puts).toHaveLength(1);
  expect(chamadas.puts[0]).toEqual({
    id: ID_SILVA,
    body: { nomeClientePotencial: 'Reforma Silva', valorEstimado: 150000.5, probabilidade: 60, etapaFunil: 'ganho' },
  });
  await expect(etapaDe(page, 'Reforma Silva')).toHaveValue('ganho');
  await expect(linha(page, 'Reforma Silva')).toContainText('150.000,50');
  await expect(kpi(page, 'Ganhas')).toHaveText('3');
  await expect(kpi(page, 'Oportunidades em aberto')).toHaveText('6');

  // Editar
  await page.getByRole('button', { name: 'Editar Padaria Pão Dourado' }).click();
  const edicao = page.getByRole('dialog', { name: 'Editar oportunidade' });
  await expect(edicao.getByLabel('Valor estimado (R$)')).toHaveValue('85000,9');
  await edicao.getByLabel('Probabilidade (%)').fill('');
  await edicao.getByLabel('Etapa').selectOption('lead');
  await edicao.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(edicao).toHaveCount(0);
  await expect(page.getByText('Oportunidade atualizada.')).toBeVisible();
  expect(chamadas.puts[1]).toEqual({
    id: ID_PADARIA,
    body: {
      nomeClientePotencial: 'Padaria Pão Dourado',
      valorEstimado: 85000.9,
      probabilidade: null,
      etapaFunil: 'lead',
    },
  });
  await expect(linha(page, 'Padaria Pão Dourado').getByRole('cell').nth(3)).toHaveText('—');
  await expect(page.getByRole('button', { name: 'Editar Padaria Pão Dourado' })).toBeFocused();

  // Filtrar por etapa e por busca (indicadores não mudam)
  await page.getByLabel('Etapa', { exact: true }).selectOption('ganho');
  await expect(page.getByRole('row')).toHaveCount(4);
  expect(chamadas.consultas[chamadas.consultas.length - 1]).toBe('?etapa=ganho');
  await expect(kpi(page, 'Ganhas')).toHaveText('3');
  await page.getByLabel('Buscar').fill('zzzz');
  await expect(page.getByText('Nenhuma oportunidade com esses filtros')).toBeVisible();
  await expect(kpi(page, 'Oportunidades em aberto')).toHaveText('7');
  await page.getByRole('button', { name: 'Limpar busca' }).click();
  await expect(page.getByLabel('Buscar')).toHaveValue('');
  await expect(page.getByLabel('Etapa', { exact: true })).toHaveValue('todas');
  await expect(page.getByRole('row')).toHaveCount(12);

  // Remover: confirmação, 204 e a linha some
  await page.getByRole('button', { name: 'Remover Edifício Vila Nova' }).click();
  const remocao = page.getByRole('dialog', { name: 'Remover oportunidade' });
  await expect(remocao).toContainText('definitiva');
  expect(chamadas.deletes).toHaveLength(0);
  await remocao.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(remocao).toHaveCount(0);
  await expect(page.getByText('Oportunidade removida.')).toBeVisible();
  await expect(linha(page, 'Edifício Vila Nova')).toHaveCount(0);
  expect(chamadas.deletes).toEqual(['70000000-0000-0000-0000-000000000001']);
  expect(chamadas.semMock).toEqual([]);
});

test('Master também acessa; o item Pipeline fica entre Fornecedores e Gestão de usuários', async ({ page }) => {
  await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto('/admin/pipeline');
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible();
  const hrefs = await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
  const empresa = hrefs.filter((h) =>
    ['/admin/fornecedores', '/admin/pipeline', '/admin/usuarios', '/admin/administracao'].includes(h),
  );
  expect(empresa).toEqual(['/admin/fornecedores', '/admin/pipeline', '/admin/usuarios', '/admin/administracao']);
});

test('Cliente é barrado em /admin/pipeline sem nenhuma chamada ao pipeline; deslogado vai ao login', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/admin/pipeline');
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText('Reforma Silva')).toHaveCount(0);
  await expect(page.getByText('Oportunidades em aberto')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Pipeline' })).toHaveCount(0);
  expect(chamadas.pipeline).toBe(0);

  const limpo = await page.context().newPage();
  const chamadasLimpo = await mockApi(limpo);
  await limpo.goto('/admin/pipeline');
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  expect(chamadasLimpo.pipeline).toBe(0);
});
