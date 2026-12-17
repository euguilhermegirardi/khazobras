import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { auditoriaApi, gerar, registro, ROTA } from '@/test/auditoria';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';
import { HttpResponse } from 'msw';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 200;

describe('Histórico - lista cheia', () => {
  it('200 registros numa resposta: uma linha e um botão de detalhes por registro', async () => {
    const api = auditoriaApi([]);
    const itens = gerar(TOTAL).map((r, i) => ({ ...r, usuarioNome: `Pessoa ${i}`, usuarioEmail: `p${i}@example.com` }));
    api.forcarLista = () => HttpResponse.json({ totalItems: TOTAL, pageIndex: 0, pageSize: 20, items: itens });
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Pessoa 0');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Pessoa 199');
    expect(tabela.querySelectorAll('button[aria-label^="Ver detalhes: "]')).toHaveLength(TOTAL);
    expect(tabela.querySelector('p[title="Pessoa 150"]')).not.toBeNull();
    expect(screen.getByText('200 registros')).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 10')).toBeInTheDocument();
  }, 10000);

  it('a última linha abre o diálogo do registro certo', async () => {
    const api = auditoriaApi([]);
    const itens = gerar(TOTAL).map((r, i) => ({ ...r, usuarioNome: `Pessoa ${i}`, usuarioEmail: `p${i}@example.com` }));
    api.forcarLista = () => HttpResponse.json({ totalItems: TOTAL, pageIndex: 0, pageSize: 20, items: itens });
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const botoes = tabela.querySelectorAll<HTMLButtonElement>('button[aria-label^="Ver detalhes: "]');
    await userEvent.setup({ pointerEventsCheck: 0, delay: null }).click(botoes[TOTAL - 1]!);

    const dialogo = await screen.findByRole('dialog', { name: 'Detalhes do registro' });
    expect(within(dialogo).getByText('Pessoa 199')).toBeInTheDocument();
    expect(within(dialogo).getByText(itens[TOTAL - 1]!.id)).toBeInTheDocument();
  }, 10000);
});

describe('Histórico - detalhes gigantes', () => {
  it('objeto com 250 chaves mostra no máximo 100 pares', async () => {
    const detalhes: Record<string, number> = {};
    for (let i = 0; i < 250; i += 1) detalhes[`chave${i}`] = i;
    const api = auditoriaApi([registro({ detalhes })]);
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    await screen.findByRole('table');

    await userEvent
      .setup({ pointerEventsCheck: 0, delay: null })
      .click(screen.getByRole('button', { name: /^Ver detalhes: / }));
    const dialogo = await screen.findByRole('dialog', { name: 'Detalhes do registro' });

    const pares = dialogo.querySelectorAll('h3 ~ dl > div');
    expect(pares).toHaveLength(100);
    expect(dialogo.textContent).toContain('chave99');
    expect(dialogo.textContent).not.toContain('chave100');
  }, 10000);

  it('lista com 250 itens mostra no máximo 100', async () => {
    const campos = Array.from({ length: 250 }, (_, i) => `campo${i}`);
    const api = auditoriaApi([registro({ detalhes: { campos } })]);
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    await screen.findByRole('table');

    await userEvent
      .setup({ pointerEventsCheck: 0, delay: null })
      .click(screen.getByRole('button', { name: /^Ver detalhes: / }));
    const dialogo = await screen.findByRole('dialog', { name: 'Detalhes do registro' });

    expect(dialogo.querySelectorAll('li')).toHaveLength(100);
    expect(dialogo.textContent).toContain('campo99');
    expect(dialogo.textContent).not.toContain('campo100');
  }, 10000);

  it('100 itens por nível em dois níveis (objeto de 150 listas de 150) fica limitado a 100 x 100', async () => {
    const detalhes: Record<string, string[]> = {};
    for (let i = 0; i < 150; i += 1) detalhes[`lista${i}`] = Array.from({ length: 150 }, (_, j) => `v${i}_${j}`);
    const api = auditoriaApi([registro({ detalhes })]);
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');
    await screen.findByRole('table');

    await userEvent
      .setup({ pointerEventsCheck: 0, delay: null })
      .click(screen.getByRole('button', { name: /^Ver detalhes: / }));
    const dialogo = await screen.findByRole('dialog', { name: 'Detalhes do registro' });

    expect(dialogo.querySelectorAll('li')).toHaveLength(100 * 100);
    expect(dialogo.textContent).not.toContain('lista100');
    expect(dialogo.textContent).not.toContain('v0_100');
  }, 10000);
});
