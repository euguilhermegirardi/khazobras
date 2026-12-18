import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProximaAcao } from '@/interfaces/proximasAcoes';
import { renderApp } from '@/test/helpers';
import { acao, proximasAcoesApi, ROTA } from '@/test/proximasAcoes';
import { server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const AVISO_TETO = 'A lista mostra no máximo 500 ações.';

const lista = (n: number): ProximaAcao[] =>
  Array.from({ length: n }, (_, i) =>
    acao({
      id: `60000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
      descricao: `Ação ${String(i).padStart(3, '0')}`,
      responsavel: i % 3 === 0 ? null : `Responsável ${i}`,
      prazo: i % 4 === 0 ? null : '2027-01-15',
      status: i % 5 === 0 ? 'Concluida' : i % 2 === 0 ? 'EmAndamento' : 'Pendente',
      atrasada: i % 7 === 0 && i % 5 !== 0,
    }),
  );

const kpi = (rotulo: string) => screen.getByText(rotulo).nextElementSibling as HTMLElement;

describe('Próximas ações - lista cheia (teto de 500)', () => {
  it('500 ações: uma linha cada, ações por linha, KPIs e o aviso de teto', async () => {
    const todas = lista(500);
    server.use(...proximasAcoesApi(todas).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(500);
    expect(linhas[0]?.textContent).toContain('Ação 000');
    expect(linhas[499]?.textContent).toContain('Ação 499');
    expect(tabela.querySelectorAll('button[aria-label^="Editar "]')).toHaveLength(500);
    expect(tabela.querySelectorAll('button[aria-label^="Excluir "]')).toHaveLength(500);
    expect(tabela.querySelectorAll('select[aria-label^="Status de "]')).toHaveLength(500);
    expect(tabela.querySelector('td[title="Ação 250"]')).not.toBeNull();

    await waitFor(() => expect(kpi('Total de ações')).toHaveTextContent(/^500$/));
    expect(kpi('Concluídas')).toHaveTextContent(
      new RegExp(`^${todas.filter((a) => a.status === 'Concluida').length}$`),
    );
    expect(kpi('Atrasadas')).toHaveTextContent(new RegExp(`^${todas.filter((a) => a.atrasada).length}$`));
    expect(screen.getByText(AVISO_TETO, { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/Use a busca ou o filtro de status para ver as demais/)).toBeInTheDocument();
  }, 10000);

  it('499 ações: sem o aviso de teto', async () => {
    server.use(...proximasAcoesApi(lista(499)).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    expect(tabela.querySelectorAll('tbody tr')).toHaveLength(499);
    expect(screen.queryByText(/A lista mostra no máximo/)).not.toBeInTheDocument();
  }, 10000);

  it('troca o status da última linha da lista cheia: o PUT vai com o id dela e o badge muda', async () => {
    const todas = lista(500);
    const api = proximasAcoesApi(todas);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const ultima = todas[499] as ProximaAcao;
    fireEvent.change(tabela.querySelector(`select[aria-label="Status de ${ultima.descricao}"]`) as HTMLElement, {
      target: { value: 'concluida' },
    });

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.id).toBe(ultima.id);
    expect(api.puts[0]?.body.status).toBe('concluida');
    await waitFor(() =>
      expect(tabela.querySelectorAll('tbody tr')[499]?.querySelectorAll('td')[3]?.textContent).toBe('Concluída'),
    );
  }, 10000);

  it('abre a confirmação de excluir de uma linha do meio da lista cheia', async () => {
    server.use(...proximasAcoesApi(lista(500)).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Excluir Ação 250"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Excluir ação' });
    expect(within(dialog).getByText(/Ação 250/)).toBeInTheDocument();
  }, 10000);
});
