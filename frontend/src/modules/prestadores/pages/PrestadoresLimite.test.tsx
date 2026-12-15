import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Prestador } from '@/interfaces/prestadores';
import { renderApp } from '@/test/helpers';
import { prestador, prestadoresApi, ROTA } from '@/test/prestadores';
import { server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 200;

const duzentos: Prestador[] = Array.from({ length: TOTAL }, (_, i) =>
  prestador({
    id: `70000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
    nome: `Prestador ${String(i).padStart(3, '0')}`,
    funcao: i % 4 === 0 ? null : `Função ${i % 7}`,
    // 100 prestadores com R$ 100,10 e 100 sem valor: o total é R$ 10.010,00
    valorContrato: i % 2 === 0 ? 100.1 : null,
  }),
);

describe('Prestadores - lista cheia', () => {
  it('200 prestadores: uma linha cada, null como "—", total somado em centavos e contagem no cartão', async () => {
    server.use(...prestadoresApi(duzentos).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Prestador 000');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Prestador 199');
    expect(tabela.querySelectorAll('button[aria-label^="Editar "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('button[aria-label^="Remover "]')).toHaveLength(TOTAL);
    expect(tabela.querySelector('td[title="Prestador 150"]')).not.toBeNull();

    const semValor = duzentos.filter((p) => p.valorContrato === null).length;
    expect(Array.from(linhas).filter((l) => !l.textContent?.includes('R$'))).toHaveLength(semValor);

    const valor = screen.getByText('Total contratado').nextElementSibling;
    await waitFor(() => expect(valor).toHaveTextContent('R$ 10.010,00'));
    expect(valor?.nextElementSibling).toHaveTextContent('200 prestadores');
  }, 10000);

  it('edita o último da lista cheia: abre preenchido e o PUT vai com o id dele', async () => {
    const api = prestadoresApi(duzentos);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Editar Prestador 199"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Editar prestador' });
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Prestador 199');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.id).toBe(duzentos[199]?.id);
    expect(api.puts[0]?.body.valorContrato).toBeNull();
  }, 10000);

  it('abre a confirmação de remover de uma linha do meio da lista cheia', async () => {
    server.use(...prestadoresApi(duzentos).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Remover Prestador 100"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Remover prestador' });
    expect(dialog).toHaveTextContent('Remover Prestador 100 desta obra?');
  }, 10000);
});
