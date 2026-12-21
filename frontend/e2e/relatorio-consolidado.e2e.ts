import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// API simulada com page.route (sem backend nem banco). O dashboard vem de mocks/dashboard-admin.json; o PDF e os erros,
// de mocks/relatorio-consolidado.json. Com CAPTURAS_DIR definido, o teste grava as imagens que o design-reviewer olha.
const API = 'http://localhost:5285';
const LER = (arquivo: string) => JSON.parse(readFileSync(new URL(`./mocks/${arquivo}`, import.meta.url), 'utf8'));

const dashboard = LER('dashboard-admin.json') as { 'GET /obras': unknown; 'GET /obras/*/dashboard-admin': unknown };
const mock = LER('relatorio-consolidado.json') as {
  'GET /obras/*/relatorio-consolidado': { contentType: string; contentDisposition: string; pdf: string };
  '429': { status: number; retryAfter: string; body: unknown };
  '504': { status: number; body: unknown };
  '500': { status: number; body: unknown };
};

const BOTAO = 'Gerar relatório consolidado (PDF)';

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

type Falha = '429' | '504' | '500' | null;

async function mockApi(page: Page, opcoes: { falhas?: Falha[]; segurarPdf?: Promise<void> } = {}) {
  const falhas = [...(opcoes.falhas ?? [])];
  const chamadas = { pdf: [] as string[], autorizacoes: [] as string[], semMock: [] as string[] };
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const metodo = req.method();
    if (metodo === 'GET' && url.pathname === '/obras') return route.fulfill({ json: dashboard['GET /obras'] });
    if (metodo === 'GET' && url.pathname === '/notificacoes/minhas') return route.fulfill({ json: [] });
    if (metodo === 'GET' && /^\/obras\/[^/]+\/dashboard-admin$/.test(url.pathname)) {
      return route.fulfill({ json: dashboard['GET /obras/*/dashboard-admin'] });
    }
    if (metodo === 'GET' && /^\/obras\/[^/]+\/relatorio-consolidado$/.test(url.pathname)) {
      chamadas.pdf.push(url.pathname);
      chamadas.autorizacoes.push(req.headers().authorization ?? '');
      if (opcoes.segurarPdf) await opcoes.segurarPdf;
      const falha = falhas.shift();
      if (falha) {
        const { status, body } = mock[falha];
        const headers = falha === '429' ? { 'Retry-After': mock['429'].retryAfter } : undefined;
        return route.fulfill({ status, json: body, headers });
      }
      const ok = mock['GET /obras/*/relatorio-consolidado'];
      return route.fulfill({
        status: 200,
        headers: {
          'Content-Type': ok.contentType,
          'Content-Disposition': ok.contentDisposition,
          'Access-Control-Expose-Headers': 'Content-Disposition, Retry-After',
        },
        body: ok.pdf,
      });
    }
    chamadas.semMock.push(`${metodo} ${url.pathname}`);
    return route.fulfill({ status: 501, json: { message: `sem mock: ${metodo} ${url.pathname}` } });
  });
  return chamadas;
}

async function capturar(page: Page, nome: string) {
  const pasta = process.env.CAPTURAS_DIR;
  if (pasta) await page.screenshot({ path: join(pasta, `${nome}.png`) });
}

test('Admin gera o PDF consolidado: confirma, vê "gerando", baixa com o nome do cabeçalho e vê o sucesso', async ({
  page,
}) => {
  let liberar = () => {};
  const segurarPdf = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  const chamadas = await mockApi(page, { segurarPdf });
  await entrarComo(page, 'Admin');
  await page.goto('/admin/obras/a1');

  await expect(page.getByRole('heading', { level: 1, name: 'Residencial Aurora' })).toBeVisible();
  await capturar(page, 'relatorio-consolidado-botao');
  await page.getByRole('button', { name: BOTAO }).click();

  const dialogo = page.getByRole('dialog', { name: 'Relatório consolidado' });
  await expect(dialogo).toContainText('Pode levar até um minuto.');
  expect(chamadas.pdf).toEqual([]);
  await capturar(page, 'relatorio-consolidado-confirmacao');

  const downloadPromise = page.waitForEvent('download');
  await dialogo.getByRole('button', { name: 'Gerar PDF' }).click();
  await expect(dialogo.getByText('Gerando o PDF... isso pode levar até um minuto')).toBeVisible();
  await expect(dialogo.getByRole('button', { name: 'Gerando…' })).toBeDisabled();
  await capturar(page, 'relatorio-consolidado-gerando');
  liberar();

  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('relatorio-consolidado-residencial-aurora-2026-12-21.pdf');
  await expect(dialogo.getByText('PDF gerado e baixado.')).toBeVisible();
  await expect(dialogo.getByRole('button', { name: 'Gerar de novo' })).toBeEnabled();
  await capturar(page, 'relatorio-consolidado-sucesso');

  expect(chamadas.pdf).toEqual(['/obras/a1/relatorio-consolidado']);
  expect(chamadas.autorizacoes).toEqual(['Bearer token-sintetico']);
  expect(chamadas.semMock).toEqual([]);
});

for (const [falha, texto] of [
  ['429', 'Há outros relatórios sendo gerados agora. Tente de novo em alguns segundos.'],
  ['504', 'A geração demorou mais que o esperado. Tente de novo; se repetir, avise o suporte.'],
  ['500', 'Código para o suporte: 00-synthetic-request-id-01'],
] as const) {
  test(`erro ${falha}: mensagem simples e "Tentar novamente" gera o PDF na segunda vez`, async ({ page }) => {
    const chamadas = await mockApi(page, { falhas: [falha] });
    await entrarComo(page, 'Admin');
    await page.goto('/admin/obras/a1');
    await page.getByRole('button', { name: BOTAO }).click();
    const dialogo = page.getByRole('dialog', { name: 'Relatório consolidado' });

    await dialogo.getByRole('button', { name: 'Gerar PDF' }).click();
    await expect(dialogo.getByText(texto)).toBeVisible();
    await capturar(page, `relatorio-consolidado-erro-${falha}`);

    const downloadPromise = page.waitForEvent('download');
    await dialogo.getByRole('button', { name: 'Tentar novamente' }).click();
    await downloadPromise;
    await expect(dialogo.getByText('PDF gerado e baixado.')).toBeVisible();
    expect(chamadas.pdf).toHaveLength(2);
  });
}

test('Client é barrado em /admin/obras/:obraId: sem botão e sem chamada ao PDF', async ({ page }) => {
  const chamadas = await mockApi(page);
  await entrarComo(page, 'Client');
  await page.goto('/admin/obras/a1');

  await expect(page.getByRole('heading', { name: 'Sem permissão' })).toBeVisible();
  await expect(page.getByRole('button', { name: BOTAO })).toHaveCount(0);
  expect(chamadas.pdf).toEqual([]);
});
