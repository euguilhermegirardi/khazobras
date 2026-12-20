import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Os dados vêm dos mocks de captura
// (e2e/mocks/estoque.json e hub-admin.json), para provar que eles seguem o contrato de backend/docs/API.md.
const API = 'http://localhost:5285';
const OBRA = 'a1';
const BASE = `/obras/${OBRA}/estoque/itens`;
const MSG_SALDO = 'Saldo insuficiente: a saída é maior que a quantidade em estoque.';
const MSG_COM_MOVIMENTACOES = 'Este item tem movimentações e não pode ser removido.';

const dashboardAdmin = JSON.parse(readFileSync(new URL('./mocks/dashboard-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras/*/dashboard-admin': unknown;
};

interface Item {
  id: string;
  obraId: string;
  nome: string;
  unidade: string;
  quantidadeAtual: number;
  createdAt: string;
  updatedAt: string;
}

interface Movimentacao {
  id: string;
  itemId: string;
  tipo: 'Entrada' | 'Saida';
  quantidade: number;
  data: string;
  createdAt: string;
}

const mock = JSON.parse(readFileSync(new URL('./mocks/estoque.json', import.meta.url), 'utf8')) as {
  'GET /obras/a1/estoque/itens': Item[];
  'GET /obras/a1/estoque/itens/*/movimentacoes': Movimentacao[];
};
const hub = JSON.parse(readFileSync(new URL('./mocks/hub-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras': unknown;
};
const ID_CIMENTO = '60000000-0000-0000-0000-000000000001';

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
  /** Chamadas a estoque. */
  estoque: number;
  consultas: string[];
  itensCriados: { auth: string; body: Record<string, unknown> }[];
  movimentacoes: { itemId: string; body: Record<string, unknown> }[];
  deletes: string[];
  /** Quantas movimentações foram gravadas (um 409 não grava). */
  gravadas: number;
  semMock: string[];
}

/** API em memória de Estoque (rotas aninhadas na obra), com a regra de saldo e a de remoção do backend. */
async function mockApi(page: Page) {
  let itens: Item[] = mock['GET /obras/a1/estoque/itens'].map((i) => ({ ...i }));
  const movs: Record<string, Movimentacao[]> = {
    [ID_CIMENTO]: [...mock['GET /obras/a1/estoque/itens/*/movimentacoes']],
  };
  const chamadas: Chamadas = {
    estoque: 0,
    consultas: [],
    itensCriados: [],
    movimentacoes: [],
    deletes: [],
    gravadas: 0,
    semMock: [],
  };
  const centavos = (n: number) => Math.round(n * 100);

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();

    if (metodo === 'GET' && url.pathname === '/obras') return route.fulfill({ json: hub['GET /obras'] });
    if (metodo === 'GET' && url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });

    if (url.pathname.startsWith(BASE)) chamadas.estoque += 1;

    if (metodo === 'GET' && url.pathname === BASE) {
      chamadas.consultas.push(url.search);
      const busca = (url.searchParams.get('busca') ?? '').toLowerCase();
      const lista = itens
        .filter((i) => !busca || i.nome.toLowerCase().includes(busca) || i.unidade.toLowerCase().includes(busca))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      return route.fulfill({ json: lista });
    }
    if (metodo === 'POST' && url.pathname === BASE) {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.itensCriados.push({ auth: req.headers().authorization ?? '', body });
      const novo: Item = {
        id: '60000000-0000-0000-0000-0000000000aa',
        obraId: OBRA,
        nome: String(body.nome),
        unidade: String(body.unidade),
        quantidadeAtual: 0,
        createdAt: '2026-12-16T12:00:00Z',
        updatedAt: '2026-12-16T12:00:00Z',
      };
      itens = [...itens, novo];
      return route.fulfill({ status: 201, json: novo, headers: { Location: `${BASE}/${novo.id}` } });
    }
    const movRota = new RegExp(`^${BASE}/([^/]+)/movimentacoes$`).exec(url.pathname)?.[1];
    if (movRota && metodo === 'GET') {
      if (!itens.some((i) => i.id === movRota)) return route.fulfill({ status: 404, json: {} });
      return route.fulfill({ json: movs[movRota] ?? [] });
    }
    if (movRota && metodo === 'POST') {
      const body = req.postDataJSON() as { tipo: 'entrada' | 'saida'; quantidade: number; data: string };
      chamadas.movimentacoes.push({ itemId: movRota, body });
      const alvo = itens.find((i) => i.id === movRota);
      if (!alvo) return route.fulfill({ status: 404, json: {} });
      const delta = body.tipo === 'entrada' ? centavos(body.quantidade) : -centavos(body.quantidade);
      const saldo = centavos(alvo.quantidadeAtual) + delta;
      if (saldo < 0) return route.fulfill({ status: 409, json: { message: MSG_SALDO } });
      const gravada: Movimentacao = {
        id: `61000000-0000-0000-0000-0000000000b${chamadas.gravadas + 1}`,
        itemId: movRota,
        tipo: body.tipo === 'entrada' ? 'Entrada' : 'Saida',
        quantidade: body.quantidade,
        data: body.data,
        createdAt: '2026-12-16T14:30:00Z',
      };
      chamadas.gravadas += 1;
      movs[movRota] = [gravada, ...(movs[movRota] ?? [])];
      itens = itens.map((i) => (i.id === movRota ? { ...i, quantidadeAtual: saldo / 100 } : i));
      return route.fulfill({ status: 201, json: { movimentacao: gravada, quantidadeAtual: saldo / 100 } });
    }
    const alvo = new RegExp(`^${BASE}/([^/]+)$`).exec(url.pathname)?.[1];
    if (alvo && metodo === 'DELETE') {
      chamadas.deletes.push(alvo);
      if (!itens.some((i) => i.id === alvo)) return route.fulfill({ status: 404, json: {} });
      if ((movs[alvo]?.length ?? 0) > 0)
        return route.fulfill({ status: 409, json: { message: MSG_COM_MOVIMENTACOES } });
      itens = itens.filter((i) => i.id !== alvo);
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

const linha = (page: Page, nome: string) => page.getByRole('row').filter({ hasText: nome });
const saldo = (page: Page, nome: string) => linha(page, nome).getByRole('cell').nth(2);
const cartao = (page: Page) => page.getByText('Itens em estoque').locator('xpath=following-sibling::p[1]');

test('Admin abre a obra, entra em Estoque pelo menu, cria item, registra entrada e saída, vê o histórico, tenta saída acima do saldo e remove', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin');
  await page.getByRole('link', { name: /Residencial Aurora/ }).click();
  await expect(page).toHaveURL(`/admin/obras/${OBRA}`);
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Estoque' }).click();
  await expect(page).toHaveURL(`/admin/obras/${OBRA}/estoque`);
  await expect(page.getByRole('heading', { level: 1, name: 'Estoque' })).toBeVisible();

  // Lista do mock: 8 itens, saldo formatado em pt-BR, zero e o limite máximo
  await expect(page.getByRole('row')).toHaveCount(9);
  await expect(cartao(page)).toHaveText('8');
  await expect(saldo(page, 'Cimento CP-II')).toHaveText('120');
  await expect(saldo(page, 'Areia média lavada')).toHaveText('18,5');
  await expect(saldo(page, 'Tinta acrílica branca 18 L')).toHaveText('0');
  await expect(saldo(page, 'Brita nº 1')).toHaveText('9.999.999.999,99');

  // Criar item (sem saldo no corpo; nasce com 0)
  await page.getByRole('button', { name: 'Adicionar item', exact: true }).click();
  const novo = page.getByRole('dialog', { name: 'Adicionar item' });
  await novo.getByLabel('Nome').fill('Pedra britada');
  await novo.getByLabel('Unidade').fill('m³');
  await novo.getByRole('button', { name: 'Adicionar item' }).click();
  await expect(novo).toHaveCount(0);
  await expect(page.getByText('Item adicionado. Registre uma entrada para lançar o saldo.')).toBeVisible();
  expect(chamadas.itensCriados).toHaveLength(1);
  expect(chamadas.itensCriados[0]?.auth).toBe('Bearer token-sintetico');
  expect(chamadas.itensCriados[0]?.body).toEqual({ nome: 'Pedra britada', unidade: 'm³' });
  await expect(saldo(page, 'Pedra britada')).toHaveText('0');
  await expect(cartao(page)).toHaveText('9');
  await expect(page.getByRole('button', { name: 'Adicionar item', exact: true })).toBeFocused();

  // Entrada de 50
  await page.getByRole('button', { name: 'Registrar movimentação de Pedra britada' }).click();
  const entrada = page.getByRole('dialog', { name: 'Registrar movimentação' });
  await expect(entrada).toContainText('Saldo atual de Pedra britada: 0 m³');
  await entrada.getByLabel('Quantidade (m³)').fill('50');
  await entrada.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(entrada).toHaveCount(0);
  await expect(page.getByText('Entrada registrada. Saldo: 50 m³')).toBeVisible();
  await expect(saldo(page, 'Pedra britada')).toHaveText('50');
  expect(chamadas.movimentacoes[0]?.body).toMatchObject({ tipo: 'entrada', quantidade: 50 });
  expect(chamadas.movimentacoes[0]?.body.data).toMatch(/^\d{4}-\d{2}-\d{2}$/);

  // Saída de 20,5
  await page.getByRole('button', { name: 'Registrar movimentação de Pedra britada' }).click();
  const saida = page.getByRole('dialog', { name: 'Registrar movimentação' });
  await saida.getByLabel('Tipo').selectOption('saida');
  await saida.getByLabel('Quantidade (m³)').fill('20,5');
  await saida.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(saida).toHaveCount(0);
  await expect(page.getByText('Saída registrada. Saldo: 29,5 m³')).toBeVisible();
  await expect(saldo(page, 'Pedra britada')).toHaveText('29,5');
  expect(chamadas.movimentacoes[1]?.body).toMatchObject({ tipo: 'saida', quantidade: 20.5 });

  // Histórico: saída em cima, depois a entrada
  await page.getByRole('button', { name: 'Histórico de Pedra britada' }).click();
  const historico = page.getByRole('dialog', { name: 'Histórico de Pedra britada' });
  await expect(historico.getByRole('row')).toHaveCount(3);
  await expect(historico.getByRole('row').nth(1)).toContainText('Saída');
  await expect(historico.getByRole('row').nth(1)).toContainText('−20,5 m³');
  await expect(historico.getByRole('row').nth(2)).toContainText('Entrada');
  await expect(historico.getByRole('row').nth(2)).toContainText('+50 m³');
  await expect(historico).toContainText('registre a movimentação oposta');
  await page.keyboard.press('Escape');
  await expect(historico).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Histórico de Pedra britada' })).toBeFocused();

  // Saída acima do saldo: 409 no campo, nada gravado
  await page.getByRole('button', { name: 'Registrar movimentação de Pedra britada' }).click();
  const excesso = page.getByRole('dialog', { name: 'Registrar movimentação' });
  await excesso.getByLabel('Tipo').selectOption('saida');
  await excesso.getByLabel('Quantidade (m³)').fill('30');
  await excesso.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(excesso.getByText(MSG_SALDO)).toBeVisible();
  await expect(excesso).toBeVisible();
  expect(chamadas.movimentacoes).toHaveLength(3);
  expect(chamadas.gravadas).toBe(2);
  await excesso.getByRole('button', { name: 'Cancelar' }).click();
  await expect(excesso).toHaveCount(0);
  await expect(saldo(page, 'Pedra britada')).toHaveText('29,5');

  // Remover item com movimentações: 409 dentro do diálogo, que continua aberto
  await page.getByRole('button', { name: 'Remover Pedra britada' }).click();
  const comMov = page.getByRole('dialog', { name: 'Remover item' });
  expect(chamadas.deletes).toHaveLength(0);
  await comMov.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(comMov.getByText(MSG_COM_MOVIMENTACOES)).toBeVisible();
  await expect(comMov).toBeVisible();
  await comMov.getByRole('button', { name: 'Cancelar' }).click();
  await expect(comMov).toHaveCount(0);
  await expect(linha(page, 'Pedra britada')).toHaveCount(1);

  // Remover item sem movimentações (Tinta, saldo 0): confirmação, 204 e a linha some
  await page.getByRole('button', { name: 'Remover Tinta acrílica branca 18 L' }).click();
  const remocao = page.getByRole('dialog', { name: 'Remover item' });
  await expect(remocao).toContainText('definitiva');
  await remocao.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(remocao).toHaveCount(0);
  await expect(page.getByText('Item removido.')).toBeVisible();
  await expect(linha(page, 'Tinta acrílica branca 18 L')).toHaveCount(0);
  await expect(cartao(page)).toHaveText('8');
  expect(chamadas.deletes).toEqual(['60000000-0000-0000-0000-0000000000aa', '60000000-0000-0000-0000-000000000003']);
  expect(chamadas.semMock).toEqual([]);
});

test('Master também acessa; Estoque vem logo antes de Prestadores no bloco da obra', async ({ page }) => {
  await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto(`/admin/obras/${OBRA}/estoque`);
  await expect(page.getByRole('heading', { level: 1, name: 'Estoque' })).toBeVisible();
  const hrefs = await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
  const daObra = hrefs.filter((h) => h.startsWith(`/admin/obras/${OBRA}`));
  expect(daObra).toHaveLength(15);
  expect(daObra.indexOf(`/admin/obras/${OBRA}/estoque`)).toBe(daObra.indexOf(`/admin/obras/${OBRA}/prestadores`) - 1);
});

test('Cliente é barrado em /admin/obras/:id/estoque sem nenhuma chamada a estoque; deslogado vai ao login', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto(`/admin/obras/${OBRA}/estoque`);
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText('Cimento CP-II')).toHaveCount(0);
  await expect(page.getByText('Itens em estoque')).toHaveCount(0);
  expect(chamadas.estoque).toBe(0);

  const limpo = await page.context().newPage();
  const chamadasLimpo = await mockApi(limpo);
  await limpo.goto(`/admin/obras/${OBRA}/estoque`);
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  expect(chamadasLimpo.estoque).toBe(0);
});
