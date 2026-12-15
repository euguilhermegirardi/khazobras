import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Dados sintéticos; contrato de backend/docs/API.md (Notificações).
const API = 'http://localhost:5285';
const OBRA = 'a1';
const ROTA = `/admin/obras/${OBRA}/notificar-cliente`;

async function entrarComo(page: Page, role: 'Admin' | 'Master' | 'Client') {
  await page.addInitScript((papel) => {
    sessionStorage.setItem(
      'khazobras.session',
      JSON.stringify({
        token: 'token-sintetico', // trellis:allow-secret (fixture sintético)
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
  destinatarios: number;
  envios: { auth: string; body: unknown }[];
  /** Qualquer chamada fora do contrato desta tela (a API simulada responde 501 e o teste confere que não houve). */
  semMock: string[];
}

async function mockApi(page: Page, opcoes: { destinatarios?: { id: string; nome: string }[] } = {}) {
  const destinatarios = opcoes.destinatarios ?? [
    { id: '30000000-0000-0000-0000-000000000001', nome: 'Ana Cliente Souza' },
    { id: '30000000-0000-0000-0000-000000000002', nome: 'Bruno Cliente Lima' },
  ];
  const chamadas: Chamadas = { destinatarios: 0, envios: [], semMock: [] };
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const metodo = req.method();
    if (metodo === 'GET' && path === `/obras/${OBRA}/notificacoes/destinatarios`) {
      chamadas.destinatarios += 1;
      return route.fulfill({ json: destinatarios });
    }
    if (metodo === 'POST' && path === `/obras/${OBRA}/notificacoes`) {
      chamadas.envios.push({ auth: req.headers().authorization ?? '', body: req.postDataJSON() });
      if (destinatarios.length === 0) {
        return route.fulfill({ status: 409, json: { message: 'Obra sem cliente ativo vinculado.' } });
      }
      return route.fulfill({ status: 201, json: { enviadas: destinatarios.length } });
    }
    if (metodo === 'GET' && path === '/notificacoes/minhas') return route.fulfill({ json: [] });
    chamadas.semMock.push(`${metodo} ${path}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${path}` } });
  });
  return chamadas;
}

test('Admin abre a tela pelo menu da obra, vê os destinatários, marca módulos, confirma e vê o sucesso', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Admin');

  await page.goto(ROTA);
  const itemMenu = page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link', { name: 'Notificar cliente' });
  await expect(itemMenu).toHaveAttribute('aria-current', 'page');
  await expect(itemMenu).toHaveAttribute('href', ROTA);
  await expect(page.getByRole('heading', { level: 1, name: 'Notificar cliente' })).toBeVisible();
  const lista = page.getByRole('list', { name: 'Clientes que vão receber o aviso' });
  await expect(lista.getByRole('listitem')).toHaveText(['Ana Cliente Souza', 'Bruno Cliente Lima']);

  const enviar = page.getByRole('button', { name: 'Notificar cliente' });
  await expect(enviar).toBeDisabled();
  await page.getByLabel('Relatório mensal').check();
  await page.getByLabel('Fechamento').check();
  await expect(enviar).toBeEnabled();

  await enviar.click();
  const dialog = page.getByRole('dialog', { name: 'Notificar cliente' });
  await expect(dialog).toContainText('Avisar 2 clientes sobre: Fechamento e Relatório mensal?');
  expect(chamadas.envios).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Enviar aviso' }).click();

  await expect(page.getByText('Aviso enviado a 2 clientes.')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(chamadas.envios).toHaveLength(1);
  expect(chamadas.envios[0]?.auth).toBe('Bearer token-sintetico');
  const corpo = chamadas.envios[0]?.body as { modulos: string[] };
  expect(Object.keys(corpo)).toEqual(['modulos']);
  expect([...corpo.modulos].sort()).toEqual(['fechamento', 'relatorio-mensal']);
  await expect(page.getByLabel('Fechamento')).not.toBeChecked();
  await expect(page.getByLabel('Relatório mensal')).not.toBeChecked();
  expect(chamadas.semMock).toEqual([]);
});

test('Esc cancela a confirmação sem enviar e a seleção continua marcada', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Master');

  await page.goto(ROTA);
  await page.getByRole('button', { name: 'Marcar todos' }).click();
  await page.getByRole('button', { name: 'Notificar cliente' }).click();
  const dialog = page.getByRole('dialog', { name: 'Notificar cliente' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(dialog).toHaveCount(0);
  expect(chamadas.envios).toHaveLength(0);
  await expect(page.getByLabel('Dashboard')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Notificar cliente' })).toBeFocused();
});

test('obra sem cliente vinculado: aviso, envio desabilitado e nenhuma notificação enviada', async ({ page }) => {
  const chamadas = await mockApi(page, { destinatarios: [] });
  await entrarComo(page, 'Admin');

  await page.goto(ROTA);
  await expect(page.getByText('Esta obra ainda não tem cliente vinculado.')).toBeVisible();
  await expect(page.getByText(/peça a um Master/)).toBeVisible();
  await page.getByLabel('Dashboard').check();
  await expect(page.getByRole('button', { name: 'Notificar cliente' })).toBeDisabled();
  expect(chamadas.envios).toHaveLength(0);
});

test('Cliente é barrado ("Sem permissão") sem chamar a API de notificações; sem sessão vai ao login', async ({
  page,
}) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');

  await page.goto(ROTA);
  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  expect(chamadas.destinatarios).toBe(0);
  expect(chamadas.envios).toHaveLength(0);

  const limpo = await page.context().newPage();
  await mockApi(limpo);
  await limpo.goto(ROTA);
  await expect(limpo.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});
