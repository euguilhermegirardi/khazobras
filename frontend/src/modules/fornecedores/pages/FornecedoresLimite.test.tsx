import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Fornecedor } from '@/interfaces/fornecedores';
import { fornecedor, fornecedoresApi, ROTA } from '@/test/fornecedores';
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

const duzentos: Fornecedor[] = Array.from({ length: TOTAL }, (_, i) =>
  fornecedor({
    id: `60000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
    nome: `Fornecedor ${String(i).padStart(3, '0')}`,
    cnpjCpf: i % 4 === 0 ? null : '12.345.678/0001-95',
    contato: i % 3 === 0 ? null : `contato${i}@example.com`,
    categoria: i % 5 === 0 ? null : `Categoria ${i % 7}`,
    ativo: i % 2 === 0,
  }),
);

describe('Fornecedores - lista cheia', () => {
  it('200 fornecedores: uma linha por fornecedor, situações contadas, null como "—", categorias sem repetir', async () => {
    server.use(...fornecedoresApi(duzentos).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Fornecedor 000');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Fornecedor 199');
    expect(tabela.querySelectorAll('button[aria-label^="Editar "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('button[aria-label^="Remover "]')).toHaveLength(TOTAL);
    expect(tabela.querySelector('td[title="Fornecedor 150"]')).not.toBeNull();

    const inativos = duzentos.filter((f) => !f.ativo).length;
    expect(Array.from(linhas).filter((l) => l.textContent?.includes('Inativo'))).toHaveLength(inativos);
    const semDocumento = duzentos.filter((f) => f.cnpjCpf === null).length;
    expect(Array.from(linhas).filter((l) => !l.textContent?.includes('12.345.678/0001-95'))).toHaveLength(semDocumento);

    await waitFor(() => expect(screen.getByText('Fornecedores ativos').nextElementSibling).toHaveTextContent('100'));
    const categorias = Array.from(screen.getByLabelText('Categoria').querySelectorAll('option')).map((o) => o.value);
    expect(categorias).toEqual(['', ...Array.from({ length: 7 }, (_, i) => `Categoria ${i}`)]);
  }, 10000);

  it('edita o último da lista cheia: abre preenchido e o PUT vai com o id dele', async () => {
    const api = fornecedoresApi(duzentos);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Editar Fornecedor 199"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Editar fornecedor' });
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Fornecedor 199');
    expect(within(dialog).getByLabelText('Situação')).toHaveValue('inativo');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.id).toBe(duzentos[199]?.id);
    expect(api.puts[0]?.body.ativo).toBe(false);
  }, 10000);

  it('abre a confirmação de remover de uma linha do meio da lista cheia', async () => {
    server.use(...fornecedoresApi(duzentos).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Remover Fornecedor 100"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Remover fornecedor' });
    expect(dialog).toHaveTextContent('Remover Fornecedor 100?');
  }, 10000);
});
