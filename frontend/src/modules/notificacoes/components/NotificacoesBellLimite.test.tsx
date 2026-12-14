import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import type { Notificacao } from '@/interfaces/notificacao';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 200;

describe('Sino de notificações: lista cheia', () => {
  it('200 notificações (50 lidas): badge "9+", todos os itens no painel, mais recente primeiro', async () => {
    const itens: Notificacao[] = Array.from({ length: TOTAL }, (_, i) => ({
      id: `n-${i}`,
      obraId: 'a1111111-1111-1111-1111-111111111111',
      userId: '11111111-1111-1111-1111-111111111111',
      modulos: ['medicoes', 'financeiro'],
      canal: 'email',
      enviadoAt: new Date(Date.UTC(2026, 0, 1) + i * 3600e3).toISOString(),
      lidaAt: i < 50 ? '2026-12-01T10:00:00Z' : null,
    }));
    server.use(
      http.get(`${API}/obras`, () => HttpResponse.json({ totalItems: 0, pageIndex: 0, pageSize: 50, items: [] })),
      http.get(`${API}/notificacoes/minhas`, () => HttpResponse.json(itens)),
    );
    renderApp('/cliente', 'Client');
    const sino = await screen.findByRole('button', { name: `Notificações, 150 não lidas` });
    expect(within(sino).getByTestId('notificacoes-badge')).toHaveTextContent('9+');

    await userEvent.setup({ pointerEventsCheck: 0, delay: null }).click(sino);
    const lista = await screen.findByRole('list', { name: 'Lista de notificações' }, { timeout: 8000 });
    const linhas = lista.querySelectorAll('li');
    expect(linhas).toHaveLength(TOTAL);
    // mais recente (i = 199) primeiro; mais antigo (i = 0, lido) por último
    expect(linhas[0]?.textContent).toContain('(não lida)');
    expect(linhas[TOTAL - 1]?.textContent).toContain('(lida)');
    expect(linhas[TOTAL - 1]?.textContent).not.toContain('(não lida)');
  }, 10000);
});
