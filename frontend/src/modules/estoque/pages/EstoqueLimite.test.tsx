import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { EstoqueItem, EstoqueMovimentacao } from '@/interfaces/estoque';
import { estoqueApi, ID_CIMENTO, item, movimentacao, ROTA } from '@/test/estoque';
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

/** Texto da coluna "Quantidade atual" da linha `i` (sem consultas pesadas por papel). */
const saldoDaLinha = (tabela: HTMLElement, i: number) =>
  tabela.querySelectorAll('tbody tr')[i]?.querySelectorAll('td')[2]?.textContent;

const duzentos: EstoqueItem[] = Array.from({ length: TOTAL }, (_, i) =>
  item({
    id: `70000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
    nome: `Material ${String(i).padStart(3, '0')}`,
    unidade: i % 2 === 0 ? 'un' : 'kg',
    quantidadeAtual: i,
  }),
);

/** `n` movimentações do item do cimento, da mais recente para a mais antiga. */
const historico = (n: number): EstoqueMovimentacao[] =>
  Array.from({ length: n }, (_, i) =>
    movimentacao({
      id: `62000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
      itemId: ID_CIMENTO,
      tipo: i % 2 === 0 ? 'Entrada' : 'Saida',
      quantidade: i + 1,
      data: '2026-12-10',
    }),
  );

describe('Estoque - lista cheia', () => {
  it('200 itens: uma linha cada, quantidade formatada, ações por linha e contagem no cartão', async () => {
    server.use(...estoqueApi(duzentos).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Material 000');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Material 199');
    expect(tabela.querySelectorAll('button[aria-label^="Registrar movimentação de "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('button[aria-label^="Histórico de "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('button[aria-label^="Editar "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('button[aria-label^="Remover "]')).toHaveLength(TOTAL);
    expect(tabela.querySelector('td[title="Material 150"]')).not.toBeNull();
    expect(saldoDaLinha(tabela, 199)).toBe('199');

    const valor = screen.getByText('Itens em estoque').nextElementSibling;
    await waitFor(() => expect(valor).toHaveTextContent(/^200$/));
  }, 10000);

  it('movimenta o último da lista cheia: o POST vai com o id dele e o saldo da linha muda', async () => {
    const api = estoqueApi(duzentos);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Registrar movimentação de Material 199"]') as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Registrar movimentação' });
    expect(dialog).toHaveTextContent('Saldo atual de Material 199: 199 kg');
    fireEvent.change(within(dialog).getByLabelText(/^Quantidade/), { target: { value: '1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Registrar' }));

    await waitFor(() => expect(api.movimentacoesEnviadas).toHaveLength(1));
    expect(api.movimentacoesEnviadas[0]?.itemId).toBe(duzentos[199]?.id);
    await waitFor(() => expect(saldoDaLinha(tabela, 199)).toBe('200'));
  }, 10000);

  it('abre a confirmação de remover de uma linha do meio da lista cheia', async () => {
    server.use(...estoqueApi(duzentos).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Remover Material 100"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Remover item' });
    expect(dialog).toHaveTextContent('Remover Material 100 desta obra?');
  }, 10000);
});

describe('Estoque - histórico no limite de 500', () => {
  async function abrirHistorico(n: number) {
    server.use(...estoqueApi([item()], { [ID_CIMENTO]: historico(n) }).handlers);
    renderApp(ROTA, 'Admin');
    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Histórico de Cimento CP-II"]') as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Histórico de Cimento CP-II' });
    await waitFor(() => expect(dialog.querySelector('table')).not.toBeNull(), { timeout: 8000 });
    return dialog;
  }

  it('500 movimentações: mostra todas, na ordem do backend, e avisa "Mostrando as 500 mais recentes."', async () => {
    const dialog = await abrirHistorico(500);

    expect(dialog.querySelectorAll('tbody tr')).toHaveLength(500);
    expect(dialog.querySelectorAll('tbody tr')[0]?.textContent).toContain('+1 saco');
    expect(dialog.querySelectorAll('tbody tr')[1]?.textContent).toContain('−2 saco');
    expect(within(dialog).getByText('Mostrando as 500 mais recentes.')).toBeInTheDocument();
  }, 10000);

  it('499 movimentações: sem o aviso de corte', async () => {
    const dialog = await abrirHistorico(499);

    expect(dialog.querySelectorAll('tbody tr')).toHaveLength(499);
    expect(within(dialog).queryByText(/Mostrando as 500/)).not.toBeInTheDocument();
  }, 10000);
});
