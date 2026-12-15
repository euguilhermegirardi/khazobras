import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { Usuario } from '@/interfaces/usuario';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { detalhe, listaApi, ROTA, usuario } from '@/test/usuariosAdmin';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 200;
const PERFIS = ['Master', 'Admin', 'Client', 'Client'] as const;

const duzentos: Usuario[] = Array.from({ length: TOTAL }, (_, i) =>
  usuario({
    id: `40000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
    name: `Usuário ${i}`,
    email: `usuario${i}@example.com`,
    role: PERFIS[i % PERFIS.length] as Usuario['role'],
    isActive: i % 5 !== 0,
    createdAt: '2026-10-01T15:00:00Z',
  }),
);

describe('Gestão de usuários: lista cheia', () => {
  it('200 usuários: uma linha por usuário, perfis e situações contados, "Obras" só nos Clientes', async () => {
    server.use(listaApi(duzentos).handler);
    renderApp(ROTA, 'Master');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Usuário 0');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Usuário 199');

    const clientes = duzentos.filter((u) => u.role === 'Client').length;
    expect(tabela.querySelectorAll('button[aria-label^="Obras de "]')).toHaveLength(clientes);
    const inativos = duzentos.filter((u) => !u.isActive).length;
    expect(tabela.querySelectorAll('button[aria-label^="Reativar "]')).toHaveLength(inativos);
    expect(tabela.querySelectorAll('button[aria-label^="Desativar "]')).toHaveLength(TOTAL - inativos);
    // Nome e e-mail longos truncam, mas o texto inteiro fica no title.
    expect(tabela.querySelector('td[title="usuario150@example.com"]')).not.toBeNull();
  }, 10000);

  it('abre a confirmação de desativar da última linha da lista cheia', async () => {
    server.use(listaApi(duzentos).handler);
    renderApp(ROTA, 'Master');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const botao = tabela.querySelector('button[aria-label="Desativar Usuário 199"]') as HTMLElement;
    fireEvent.click(botao);

    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    expect(dialog).toHaveTextContent('Usuário 199 não conseguirá mais entrar no sistema.');
  }, 10000);

  it('abre as obras de um cliente no meio da lista cheia (pedindo só o detalhe dele)', async () => {
    const alvo = duzentos.find((u) => u.id.endsWith('000000000102')) as Usuario; // índice 102 -> Client
    expect(alvo.role).toBe('Client');
    const detalhes: string[] = [];
    server.use(
      listaApi(duzentos).handler,
      http.get(`${API}/users/:id`, ({ params }) => {
        detalhes.push(String(params.id));
        return HttpResponse.json(detalhe(alvo, []));
      }),
      http.get(`${API}/obras`, () => HttpResponse.json({ totalItems: 0, pageIndex: 0, pageSize: 100, items: [] })),
    );
    renderApp(ROTA, 'Master');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Obras de Usuário 102"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Obras de Usuário 102' });
    expect(await within(dialog).findByText('Nenhuma obra vinculada')).toBeInTheDocument();
    await waitFor(() => expect(detalhes).toEqual([alvo.id]));
  }, 10000);
});
