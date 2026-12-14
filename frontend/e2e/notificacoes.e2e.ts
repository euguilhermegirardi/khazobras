import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). Dados sintéticos.
const API = 'http://localhost:5285';

async function entrarComo(page: Page, role: 'Client' | 'Admin') {
  await page.addInitScript((papel) => {
    sessionStorage.setItem(
      'khazobras.session',
      JSON.stringify({
        token: 'token-sintetico', // trellis:allow-secret (valor sintético de teste)
        expiresAt: new Date(Date.now() + 3600e3).toISOString(),
        userId: '00000000-0000-0000-0000-000000000001',
        name: 'Usuário Teste',
        email: 'teste@example.com',
        role: papel,
      }),
    );
  }, role);
}

const obras = { totalItems: 0, pageIndex: 0, pageSize: 50, items: [] };

test('cliente vê o badge, abre o painel, abre a obra e a notificação passa a lida', async ({ page }) => {
  let lidaAt: string | null = null;
  const posts: string[] = [];
  await page.route(`${API}/**`, (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === 'GET' && path === '/obras') return route.fulfill({ json: obras });
    if (req.method() === 'GET' && path === '/notificacoes/minhas') {
      return route.fulfill({
        json: [
          {
            id: 'n1',
            obraId: 'a1',
            userId: '00000000-0000-0000-0000-000000000001',
            modulos: ['medicoes', 'financeiro'],
            canal: 'email',
            enviadoAt: '2026-10-14T14:30:00Z',
            lidaAt,
          },
        ],
      });
    }
    if (req.method() === 'POST' && path === '/notificacoes/n1/marcar-lida') {
      posts.push(path);
      lidaAt = '2026-10-15T10:00:00Z';
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 404, json: { message: `sem mock: ${req.method()} ${path}` } });
  });
  await entrarComo(page, 'Client');

  await page.goto('/cliente');
  const sino = page.getByRole('button', { name: 'Notificações, 1 não lida' });
  await expect(sino).toBeVisible();
  await expect(page.getByTestId('notificacoes-badge')).toHaveText('1');

  await sino.click();
  const item = page.getByRole('list', { name: 'Lista de notificações' }).getByRole('link');
  await expect(item).toContainText('Atualizamos: Fechamento e Financeiro');
  await expect(item).toHaveAttribute('href', '/cliente/obras/a1');

  await item.click();
  await expect(page).toHaveURL(/\/cliente\/obras\/a1$/);
  await expect(page.getByRole('button', { name: 'Notificações' })).toBeVisible();
  await expect(page.getByTestId('notificacoes-badge')).toHaveCount(0);
  expect(posts).toEqual(['/notificacoes/n1/marcar-lida']);
});

test('admin não tem sino de notificações', async ({ page }) => {
  let chamouNotificacoes = false;
  await page.route(`${API}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/notificacoes')) chamouNotificacoes = true;
    return route.fulfill({ json: obras });
  });
  await entrarComo(page, 'Admin');

  await page.goto('/admin');
  await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Notificações/ })).toHaveCount(0);
  expect(chamouNotificacoes).toBe(false);
});
