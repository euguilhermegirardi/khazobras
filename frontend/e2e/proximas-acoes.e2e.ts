import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Os dados vêm dos mocks de captura
// (e2e/mocks/proximas-acoes.json e hub-admin.json), para provar que eles seguem o contrato de backend/docs/API.md.
const API = 'http://localhost:5285';
const OBRA = 'a1';
const BASE = `/obras/${OBRA}/proximas-acoes`;
const HOJE = '2026-12-18';

type StatusResposta = 'Pendente' | 'EmAndamento' | 'Concluida';
type StatusRequest = 'pendente' | 'em_andamento' | 'concluida';

interface Acao {
  id: string;
  obraId: string;
  descricao: string;
  responsavel: string | null;
  prazo: string | null;
  status: StatusResposta;
  atrasada: boolean;
  createdAt: string;
  updatedAt: string;
}

interface Corpo {
  descricao: string;
  responsavel: string | null;
  prazo: string | null;
  status: StatusRequest;
}

const RESPOSTA: Record<StatusRequest, StatusResposta> = {
  pendente: 'Pendente',
  em_andamento: 'EmAndamento',
  concluida: 'Concluida',
};

const mock = JSON.parse(readFileSync(new URL('./mocks/proximas-acoes.json', import.meta.url), 'utf8')) as {
  'GET /obras/a1/proximas-acoes': Acao[];
};
const hub = JSON.parse(readFileSync(new URL('./mocks/hub-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras': unknown;
};

const dashboardAdmin = JSON.parse(readFileSync(new URL('./mocks/dashboard-admin.json', import.meta.url), 'utf8')) as {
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

interface Chamadas {
  /** Chamadas a próximas ações. */
  acoes: number;
  consultas: string[];
  posts: { auth: string; body: Corpo }[];
  puts: { id: string; body: Corpo }[];
  deletes: string[];
  semMock: string[];
}

/** O backend marca `atrasada` = prazo anterior a hoje e status diferente de Concluida. */
const atrasada = (prazo: string | null, status: StatusResposta) =>
  prazo !== null && prazo < HOJE && status !== 'Concluida';

/** API em memória de próximas ações (rotas aninhadas na obra), com a regra de `atrasada` do backend. */
async function mockApi(page: Page) {
  let acoes: Acao[] = mock['GET /obras/a1/proximas-acoes'].map((a) => ({ ...a }));
  const chamadas: Chamadas = { acoes: 0, consultas: [], posts: [], puts: [], deletes: [], semMock: [] };

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();

    if (metodo === 'GET' && url.pathname === '/obras') return route.fulfill({ json: hub['GET /obras'] });
    if (metodo === 'GET' && url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });

    if (url.pathname.startsWith(BASE)) chamadas.acoes += 1;

    if (metodo === 'GET' && url.pathname === BASE) {
      chamadas.consultas.push(url.search);
      return route.fulfill({ json: acoes });
    }
    if (metodo === 'POST' && url.pathname === BASE) {
      const body = req.postDataJSON() as Corpo;
      chamadas.posts.push({ auth: req.headers().authorization ?? '', body });
      const status = RESPOSTA[body.status];
      const nova: Acao = {
        id: '60000000-0000-0000-0000-0000000000aa',
        obraId: OBRA,
        descricao: body.descricao,
        responsavel: body.responsavel,
        prazo: body.prazo,
        status,
        atrasada: atrasada(body.prazo, status),
        createdAt: `${HOJE}T12:00:00Z`,
        updatedAt: `${HOJE}T12:00:00Z`,
      };
      acoes = [...acoes, nova];
      return route.fulfill({ status: 201, json: nova, headers: { Location: `${BASE}/${nova.id}` } });
    }
    const alvo = new RegExp(`^${BASE}/([^/]+)$`).exec(url.pathname)?.[1];
    if (alvo && metodo === 'PUT') {
      const body = req.postDataJSON() as Corpo;
      chamadas.puts.push({ id: alvo, body });
      const atual = acoes.find((a) => a.id === alvo);
      if (!atual) return route.fulfill({ status: 404, json: {} });
      const status = RESPOSTA[body.status];
      const nova: Acao = {
        ...atual,
        descricao: body.descricao,
        responsavel: body.responsavel,
        prazo: body.prazo,
        status,
        atrasada: atrasada(body.prazo, status),
        updatedAt: `${HOJE}T13:00:00Z`,
      };
      acoes = acoes.map((a) => (a.id === alvo ? nova : a));
      return route.fulfill({ json: nova });
    }
    if (alvo && metodo === 'DELETE') {
      chamadas.deletes.push(alvo);
      if (!acoes.some((a) => a.id === alvo)) return route.fulfill({ status: 404, json: {} });
      acoes = acoes.filter((a) => a.id !== alvo);
      return route.fulfill({ status: 204 });
    }
    if (metodo === 'GET' && url.pathname === `/obras/${OBRA}/dashboard-admin`) {
      return route.fulfill({ json: dashboardAdmin['GET /obras/*/dashboard-admin'] });
    }
    chamadas.semMock.push(`${metodo} ${url.pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return chamadas;
}

const linha = (page: Page, descricao: string) => page.getByRole('row').filter({ hasText: descricao });
const kpi = (page: Page, rotulo: string) =>
  page.getByText(rotulo, { exact: true }).locator('xpath=following-sibling::p[1]');

test('Admin abre a obra, entra em Próximas ações pelo menu, cria, edita, troca o status e exclui uma ação', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto('/admin');
  await page.getByRole('link', { name: /Residencial Aurora/ }).click();
  await expect(page).toHaveURL(`/admin/obras/${OBRA}`);
  const menu = page.getByRole('navigation', { name: 'Navegação principal' });
  await menu.getByRole('link', { name: 'Próximas ações' }).click();
  await expect(page).toHaveURL(`/admin/obras/${OBRA}/proximas-acoes`);
  await expect(page.getByRole('heading', { level: 1, name: 'Próximas ações' })).toBeVisible();

  // Lista do mock: 7 ações, KPIs e o badge "Atrasada" no lugar do status
  await expect(page.getByRole('row')).toHaveCount(8);
  await expect(kpi(page, 'Total de ações')).toHaveText('7');
  await expect(kpi(page, 'Em aberto')).toHaveText('6');
  await expect(kpi(page, 'Atrasadas')).toHaveText('2');
  await expect(kpi(page, 'Concluídas')).toHaveText('1');
  await expect(linha(page, 'Pedir cimento para a laje do 2º andar')).toContainText('Atrasada');
  await expect(linha(page, 'Pedir cimento para a laje do 2º andar')).toContainText('10/12/2026');
  await expect(linha(page, 'Revisar o projeto hidráulico')).toContainText('Sem prazo');
  await expect(linha(page, 'Contratar o eletricista')).toContainText('Concluída');

  // Criar (só a descrição: responsável e prazo null, status pendente)
  await page.getByRole('button', { name: 'Adicionar ação', exact: true }).click();
  const nova = page.getByRole('dialog', { name: 'Adicionar ação' });
  await nova.getByLabel('Descrição').fill('Conferir o prumo das paredes');
  await nova.getByRole('button', { name: 'Adicionar ação' }).click();
  await expect(nova).toHaveCount(0);
  await expect(page.getByText('Ação adicionada.')).toBeVisible();
  expect(chamadas.posts).toHaveLength(1);
  expect(chamadas.posts[0]?.auth).toBe('Bearer token-sintetico');
  expect(chamadas.posts[0]?.body).toEqual({
    descricao: 'Conferir o prumo das paredes',
    responsavel: null,
    prazo: null,
    status: 'pendente',
  });
  await expect(linha(page, 'Conferir o prumo das paredes')).toContainText('Sem prazo');
  await expect(kpi(page, 'Total de ações')).toHaveText('8');
  await expect(page.getByRole('button', { name: 'Adicionar ação', exact: true })).toBeFocused();

  // Editar: responsável e prazo no passado => passa a "Atrasada"
  await page.getByRole('button', { name: 'Editar Conferir o prumo das paredes' }).click();
  const edicao = page.getByRole('dialog', { name: 'Editar ação' });
  await expect(edicao.getByLabel('Descrição')).toHaveValue('Conferir o prumo das paredes');
  await edicao.getByLabel('Responsável').fill('Mestre de obras');
  await edicao.getByLabel('Prazo').fill('2026-12-15');
  await edicao.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(edicao).toHaveCount(0);
  await expect(page.getByText('Ação atualizada.')).toBeVisible();
  expect(chamadas.puts[0]).toEqual({
    id: '60000000-0000-0000-0000-0000000000aa',
    body: {
      descricao: 'Conferir o prumo das paredes',
      responsavel: 'Mestre de obras',
      prazo: '2026-12-15',
      status: 'pendente',
    },
  });
  await expect(linha(page, 'Conferir o prumo das paredes')).toContainText('15/12/2026');
  await expect(linha(page, 'Conferir o prumo das paredes')).toContainText('Atrasada');
  await expect(kpi(page, 'Atrasadas')).toHaveText('3');
  await expect(page.getByRole('button', { name: 'Editar Conferir o prumo das paredes' })).toBeFocused();

  // Trocar o status na linha (PUT completo): concluir tira o atraso
  await page.getByLabel('Status de Conferir o prumo das paredes').selectOption('concluida');
  await expect(page.getByText('Status atualizado.')).toBeVisible();
  expect(chamadas.puts[1]).toEqual({
    id: '60000000-0000-0000-0000-0000000000aa',
    body: {
      descricao: 'Conferir o prumo das paredes',
      responsavel: 'Mestre de obras',
      prazo: '2026-12-15',
      status: 'concluida',
    },
  });
  await expect(linha(page, 'Conferir o prumo das paredes')).toContainText('Concluída');
  await expect(linha(page, 'Conferir o prumo das paredes')).not.toContainText('Atrasada');
  await expect(kpi(page, 'Atrasadas')).toHaveText('2');
  await expect(kpi(page, 'Concluídas')).toHaveText('2');

  // Excluir com confirmação (cancelar primeiro não apaga)
  await page.getByRole('button', { name: 'Excluir Conferir o prumo das paredes' }).click();
  const exclusao = page.getByRole('dialog', { name: 'Excluir ação' });
  await expect(exclusao).toContainText('definitiva');
  await exclusao.getByRole('button', { name: 'Cancelar' }).click();
  await expect(exclusao).toHaveCount(0);
  expect(chamadas.deletes).toHaveLength(0);

  await page.getByRole('button', { name: 'Excluir Conferir o prumo das paredes' }).click();
  await page
    .getByRole('dialog', { name: 'Excluir ação' })
    .getByRole('button', { name: 'Excluir', exact: true })
    .click();
  await expect(page.getByText('Ação excluída.')).toBeVisible();
  await expect(linha(page, 'Conferir o prumo das paredes')).toHaveCount(0);
  await expect(kpi(page, 'Total de ações')).toHaveText('7');
  expect(chamadas.deletes).toEqual(['60000000-0000-0000-0000-0000000000aa']);
  expect(chamadas.semMock).toEqual([]);
});

test('Master também acessa; Próximas ações vem logo depois do Dashboard no bloco da obra', async ({ page }) => {
  await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto(`/admin/obras/${OBRA}/proximas-acoes`);
  await expect(page.getByRole('heading', { level: 1, name: 'Próximas ações' })).toBeVisible();
  const hrefs = await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
  const daObra = hrefs.filter((h) => h.startsWith(`/admin/obras/${OBRA}`));
  expect(daObra).toHaveLength(14);
  expect(daObra[0]).toBe(`/admin/obras/${OBRA}`);
  expect(daObra[1]).toBe(`/admin/obras/${OBRA}/proximas-acoes`);
});

test('Cliente é barrado em /admin/obras/:id/proximas-acoes sem nenhuma chamada; deslogado vai ao login', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto(`/admin/obras/${OBRA}/proximas-acoes`);
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText('Pedir cimento para a laje do 2º andar')).toHaveCount(0);
  await expect(page.getByText('Total de ações')).toHaveCount(0);
  expect(chamadas.acoes).toBe(0);

  const limpo = await page.context().newPage();
  const chamadasLimpo = await mockApi(limpo);
  await limpo.goto(`/admin/obras/${OBRA}/proximas-acoes`);
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  expect(chamadasLimpo.acoes).toBe(0);
});
