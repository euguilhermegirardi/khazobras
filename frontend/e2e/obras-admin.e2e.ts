import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). A lista inicial vem do mock de captura da tela
// (e2e/mocks/obras-admin.json), para provar que ele segue o contrato de backend/docs/API.md.
const API = 'http://localhost:5285';

interface Obra {
  id: string;
  nome: string;
  endereco: string | null;
  valorContratado: number;
  dataInicio: string | null;
  dataPrevisaoTermino: string | null;
  status: 'EmAndamento' | 'Concluida' | 'Pausada';
  createdAt: string;
  clienteNome: string | null;
}

const mock = JSON.parse(readFileSync(new URL('./mocks/obras-admin.json', import.meta.url), 'utf8')) as {
  'GET /obras': { items: Obra[] };
};

const STATUS: Record<string, Obra['status']> = {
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

interface Chamadas {
  /** Tudo que a página pediu, menos o sino de notificações. */
  total: string[];
  posts: { auth: string; body: Record<string, unknown> }[];
  puts: { id: string; body: Record<string, unknown> }[];
}

interface Falhas {
  /** Respostas de erro a servir (uma por chamada) antes de voltar a responder normalmente. */
  post: { status: number; json: unknown }[];
  put: { status: number; json: unknown }[];
}

/** API em memória de Obras: GET paginado (mais nova primeiro), POST 201, PUT 200/404, com falhas programáveis. */
async function mockApi(page: Page) {
  let lista: Obra[] = mock['GET /obras'].items.map((o) => ({ ...o }));
  const chamadas: Chamadas = { total: [], posts: [], puts: [] };
  const falhas: Falhas = { post: [], put: [] };

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();
    if (url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });
    chamadas.total.push(`${metodo} ${url.pathname}`);

    if (metodo === 'GET' && url.pathname === '/obras') {
      const pageIndex = Number(url.searchParams.get('pageIndex') ?? 0);
      const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
      return route.fulfill({
        json: {
          totalItems: lista.length,
          pageIndex,
          pageSize,
          items: lista.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize),
        },
      });
    }
    if (metodo === 'POST' && url.pathname === '/obras') {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.posts.push({ auth: req.headers().authorization ?? '', body });
      const falha = falhas.post.shift();
      if (falha) return route.fulfill(falha);
      const nova: Obra = {
        id: 'd4000000-0000-0000-0000-0000000000aa',
        nome: String(body.nome),
        endereco: (body.endereco as string | null) ?? null,
        valorContratado: Number(body.valorContratado),
        dataInicio: (body.dataInicio as string | null) ?? null,
        dataPrevisaoTermino: (body.dataPrevisaoTermino as string | null) ?? null,
        status: 'EmAndamento',
        createdAt: '2026-12-20T12:00:00Z',
        clienteNome: (body.clienteNome as string | null) ?? null,
      };
      lista = [nova, ...lista];
      return route.fulfill({ status: 201, headers: { Location: `/obras/${nova.id}` }, json: nova });
    }
    const alvo = /^\/obras\/([^/]+)$/.exec(url.pathname)?.[1];
    if (alvo && metodo === 'PUT') {
      const body = req.postDataJSON() as Record<string, unknown>;
      chamadas.puts.push({ id: alvo, body });
      const falha = falhas.put.shift();
      if (falha) return route.fulfill(falha);
      const atual = lista.find((o) => o.id === alvo);
      if (!atual) return route.fulfill({ status: 404, json: {} });
      const nova = {
        ...atual,
        ...(body as Partial<Obra>),
        clienteNome: (body.clienteNome as string | null) ?? null,
        status: STATUS[String(body.status)] ?? atual.status,
      };
      lista = lista.map((o) => (o.id === alvo ? nova : o));
      return route.fulfill({ json: nova });
    }
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return { chamadas, falhas };
}

const card = (page: Page, nome: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: nome }) });

const erro400 = (errors: Record<string, string[]>) => ({
  status: 400,
  json: { title: 'One or more validation errors occurred.', status: 400, errors },
});

for (const role of ['Admin', 'Master'] as const) {
  test(`${role} cria uma obra e a vê no hub, depois edita (status, valor reduzido com aviso)`, async ({ page }) => {
    const { chamadas } = await mockApi(page);
    await entrarComo(page, role);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1, name: 'Meus projetos' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Residencial Aurora',
      'Residencial Jardim Modelo',
      'Edifício Horizonte',
    ]);

    // Criar
    await page.getByRole('button', { name: 'Nova obra' }).click();
    const novo = page.getByRole('dialog', { name: 'Nova obra' });
    await expect(novo.getByLabel('Situação')).toHaveCount(0);
    await novo.getByLabel('Nome', { exact: true }).fill('Casa Nova');
    await novo.getByLabel('Cliente (nome do contratante)').fill('  João Lima ');
    await novo.getByLabel('Valor contratado (R$)').fill('350.000,50');
    await novo.getByLabel('Início').fill('2026-05-10');
    await novo.getByLabel('Previsão de término').fill('2027-01-31');
    await novo.getByRole('button', { name: 'Criar obra' }).click();

    await expect(novo).toHaveCount(0);
    await expect(page.getByText('Obra criada.')).toBeVisible();
    expect(chamadas.posts).toHaveLength(1);
    expect(chamadas.posts[0]?.auth).toBe('Bearer token-sintetico');
    expect(chamadas.posts[0]?.body).toEqual({
      nome: 'Casa Nova',
      endereco: null,
      valorContratado: 350000.5,
      dataInicio: '2026-05-10',
      dataPrevisaoTermino: '2027-01-31',
      clienteNome: 'João Lima',
    });
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Casa Nova');
    await expect(card(page, 'Casa Nova')).toContainText('Cliente: João Lima');
    await expect(card(page, 'Casa Nova')).toContainText('Em andamento');
    await expect(card(page, 'Casa Nova')).toContainText('350.000,50');
    await expect(page.getByRole('button', { name: 'Nova obra' })).toBeFocused();

    // Editar: pausar e reduzir o valor (aviso aparece, não bloqueia)
    await page.getByRole('button', { name: 'Editar Residencial Aurora' }).click();
    const edicao = page.getByRole('dialog', { name: 'Editar obra' });
    await expect(edicao.getByLabel('Nome', { exact: true })).toHaveValue('Residencial Aurora');
    await expect(edicao.getByLabel('Valor contratado (R$)')).toHaveValue('552055,00');
    await expect(edicao.getByText(/Reduzir o valor contratado/)).toHaveCount(0);
    await edicao.getByLabel('Valor contratado (R$)').fill('500.000,00');
    await expect(edicao.getByText(/Reduzir o valor contratado muda os percentuais e saldos/)).toBeVisible();
    await edicao.getByLabel('Situação').selectOption('pausada');
    await edicao.getByRole('button', { name: 'Salvar alterações' }).click();

    await expect(edicao).toHaveCount(0);
    await expect(page.getByText('Obra atualizada.')).toBeVisible();
    expect(chamadas.puts).toEqual([
      {
        id: 'a1',
        body: {
          nome: 'Residencial Aurora',
          endereco: 'Rua Exemplo, 100 — Vila Aurora-SP',
          valorContratado: 500000,
          dataInicio: '2025-02-03',
          dataPrevisaoTermino: '2026-09-30',
          clienteNome: 'Maria Souza',
          status: 'pausada',
        },
      },
    ]);
    await expect(card(page, 'Residencial Aurora')).toContainText('Pausada');
    await expect(card(page, 'Residencial Aurora')).toContainText('500.000,00');
    await expect(page.getByRole('button', { name: 'Editar Residencial Aurora' })).toBeFocused();
  });
}

test('Admin: 400 cai no campo certo e corrigir reenvia; 500 mostra o requestId e "Tentar novamente" salva', async ({
  page,
}) => {
  const { chamadas, falhas } = await mockApi(page);
  await entrarComo(page, 'Admin');
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Residencial Aurora');

  // 400 por campo (chaves PascalCase do ASP.NET)
  falhas.post.push(erro400({ Nome: ['O nome já está em uso.'], ValorContratado: ['Valor inválido.'] }));
  await page.getByRole('button', { name: 'Nova obra' }).click();
  const novo = page.getByRole('dialog', { name: 'Nova obra' });
  await novo.getByLabel('Nome', { exact: true }).fill('Casa Nova');
  await novo.getByLabel('Valor contratado (R$)').fill('100');
  await novo.getByRole('button', { name: 'Criar obra' }).click();

  await expect(novo.getByText('O nome já está em uso.')).toBeVisible();
  await expect(novo.getByText('Valor inválido.')).toBeVisible();
  await expect(novo.getByLabel('Nome', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(novo.getByLabel('Nome', { exact: true })).toBeFocused();
  await expect(novo).toBeVisible();

  // 500 com requestId
  falhas.post.push({ status: 500, json: { requestId: 'req-e2e-obra-500', message: 'Erro interno.' } });
  await novo.getByLabel('Nome', { exact: true }).fill('Casa Nova 2');
  await novo.getByRole('button', { name: 'Criar obra' }).click();
  await expect(novo.getByRole('alert')).toContainText('req-e2e-obra-500');
  await expect(novo.getByLabel('Nome', { exact: true })).toHaveValue('Casa Nova 2');

  await novo.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(novo).toHaveCount(0);
  await expect(page.getByText('Obra criada.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Casa Nova 2');
  expect(chamadas.posts.map((p) => p.body.nome)).toEqual(['Casa Nova', 'Casa Nova 2', 'Casa Nova 2']);

  // PUT com 500 e depois 403 dentro do diálogo
  falhas.put.push({ status: 500, json: { requestId: 'req-e2e-put-500', message: 'Erro interno.' } });
  await page.getByRole('button', { name: 'Editar Edifício Horizonte' }).click();
  const edicao = page.getByRole('dialog', { name: 'Editar obra' });
  await edicao.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(edicao.getByRole('alert')).toContainText('req-e2e-put-500');
  falhas.put.push({ status: 403, json: {} });
  await edicao.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(edicao.getByText(/não tem permissão/i)).toBeVisible();
  await edicao.getByRole('button', { name: 'Cancelar' }).click();
  await expect(edicao).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Editar Edifício Horizonte' })).toBeFocused();
});

test('validação no navegador: término antes do início não envia nada', async ({ page }) => {
  const { chamadas } = await mockApi(page);
  await entrarComo(page, 'Admin');
  await page.goto('/admin');

  await page.getByRole('button', { name: 'Nova obra' }).click();
  const novo = page.getByRole('dialog', { name: 'Nova obra' });
  await novo.getByLabel('Nome', { exact: true }).fill('Casa Nova');
  await novo.getByLabel('Valor contratado (R$)').fill('abc');
  await novo.getByLabel('Início').fill('2026-05-10');
  await novo.getByLabel('Previsão de término').fill('2026-05-09');
  await novo.getByRole('button', { name: 'Criar obra' }).click();

  await expect(novo.getByText(/Informe o valor contratado em reais/)).toBeVisible();
  await expect(novo.getByText('A previsão de término não pode ser anterior ao início.')).toBeVisible();
  await novo.getByRole('button', { name: 'Cancelar' }).click();
  await expect(novo).toHaveCount(0);
  expect(chamadas.posts).toHaveLength(0);
});

test('Cliente não vê "Nova obra" nem "Editar"; /admin o barra sem escrever nada; deslogado vai ao login', async ({
  page,
}) => {
  const { chamadas } = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto('/cliente');
  await expect(page.getByRole('heading', { level: 1, name: 'Suas obras' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Residencial Aurora' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Nova obra|Editar/ })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // O modo dev do React pode repetir a leitura; o que importa é que só existe leitura de /obras.
  expect(chamadas.total.length).toBeGreaterThan(0);
  expect(chamadas.total.every((c) => c === 'GET /obras')).toBe(true);
  const leituras = chamadas.total.length;

  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Nova obra|Editar/ })).toHaveCount(0);
  await expect(page.getByText('Residencial Aurora')).toHaveCount(0);
  expect(chamadas.posts).toHaveLength(0);
  expect(chamadas.puts).toHaveLength(0);
  // A tela barrada não fez nenhuma chamada nova.
  expect(chamadas.total).toHaveLength(leituras);

  const limpo = await page.context().newPage();
  await mockApi(limpo);
  await limpo.goto('/admin');
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});
