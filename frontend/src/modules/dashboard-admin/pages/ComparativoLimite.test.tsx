import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { comparativo, comparativoApi, comparativoObra, ROTA_COMPARATIVO } from '@/test/dashboardAdmin';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 200;

const obras = () =>
  Array.from({ length: TOTAL }, (_, i) =>
    comparativoObra({
      obraId: `770e8400-e29b-41d4-a716-${String(i).padStart(12, '0')}`,
      nome: `Obra ${String(i).padStart(3, '0')}`,
    }),
  );

describe('Comparativo - lista cheia', () => {
  it('200 obras (o limite do backend, truncado): uma linha e um link por obra, com o aviso de truncado', async () => {
    server.use(...comparativoApi(comparativo({ items: obras(), truncado: true, limite: TOTAL })).handlers);
    renderApp(ROTA_COMPARATIVO, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Obra 000');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Obra 199');
    expect(tabela.querySelectorAll('a[aria-label^="Abrir dashboard de "]')).toHaveLength(TOTAL);
    expect(tabela.querySelector('td[title="Obra 150"]')).not.toBeNull();
    expect(screen.getByText(/Mostrando só as primeiras 200 obras/)).toBeInTheDocument();
  }, 10000);

  it('o link da última linha aponta para o dashboard da obra certa', async () => {
    server.use(...comparativoApi(comparativo({ items: obras(), truncado: false })).handlers);
    renderApp(ROTA_COMPARATIVO, 'Master');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const ultima = tabela.querySelectorAll('tbody tr')[TOTAL - 1] as HTMLElement;
    const link = within(ultima).getByRole('link', { hidden: true });
    expect(link).toHaveAttribute('href', '/admin/obras/770e8400-e29b-41d4-a716-000000000199');
    expect(screen.queryByText(/Mostrando só as primeiras/)).not.toBeInTheDocument();
  }, 10000);
});
