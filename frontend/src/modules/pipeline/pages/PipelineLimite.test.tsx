import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Oportunidade } from '@/interfaces/pipeline';
import { renderApp } from '@/test/helpers';
import { oportunidade, pipelineApi, ROTA } from '@/test/pipeline';
import { server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 200;
const ETAPAS = ['Lead', 'Contato', 'Proposta', 'Negociacao', 'Ganho', 'Perdido'];

/** 200 oportunidades: 4 em cada etapa de aberto por rodada, valor 1000 * (i + 1), probabilidade i % 101. */
const duzentas: Oportunidade[] = Array.from({ length: TOTAL }, (_, i) =>
  oportunidade({
    id: `80000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
    nomeClientePotencial: `Cliente ${String(i).padStart(3, '0')}`,
    valorEstimado: 1000 * (i + 1),
    probabilidade: i % 101,
    etapaFunil: ETAPAS[i % ETAPAS.length] as string,
  }),
);

const kpi = (rotulo: string) => screen.getByText(rotulo).nextElementSibling as HTMLElement;

describe('Pipeline - lista cheia', () => {
  it('200 oportunidades: uma linha cada, ações e seletor por linha, indicadores da lista inteira', async () => {
    server.use(...pipelineApi(duzentas).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Cliente 000');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Cliente 199');
    expect(tabela.querySelectorAll('button[aria-label^="Editar "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('button[aria-label^="Remover "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('select[aria-label^="Etapa de "]')).toHaveLength(TOTAL);
    expect(tabela.querySelector('td[title="Cliente 150"]')).not.toBeNull();

    // Em aberto: índices com i % 6 em 0..3 (Lead, Contato, Proposta, Negociacao) = 134; ganhas: i % 6 = 4 = 33.
    const emAberto = duzentas.filter((o) => ['Lead', 'Contato', 'Proposta', 'Negociacao'].includes(o.etapaFunil));
    const ganhas = duzentas.filter((o) => o.etapaFunil === 'Ganho');
    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(String(emAberto.length)));
    expect(kpi('Ganhas')).toHaveTextContent(String(ganhas.length));
    const soma = emAberto.reduce((s, o) => s + (o.valorEstimado ?? 0), 0);
    expect(kpi('Valor em aberto').textContent?.replace(/\s/g, ' ')).toBe(
      `R$ ${soma.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
    );
  }, 10000);

  it('move a última da lista cheia: o PUT vai com o id dela e a etapa da linha muda', async () => {
    const api = pipelineApi(duzentas);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const seletor = tabela.querySelector('select[aria-label="Etapa de Cliente 199"]') as HTMLSelectElement;
    fireEvent.change(seletor, { target: { value: 'ganho' } });

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.id).toBe(duzentas[199]?.id);
    expect(api.puts[0]?.body).toMatchObject({ nomeClientePotencial: 'Cliente 199', etapaFunil: 'ganho' });
    await waitFor(() =>
      expect((tabela.querySelector('select[aria-label="Etapa de Cliente 199"]') as HTMLSelectElement).value).toBe(
        'ganho',
      ),
    );
  }, 10000);

  it('abre a confirmação de remover de uma linha do meio da lista cheia', async () => {
    server.use(...pipelineApi(duzentas).handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Remover Cliente 100"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Remover oportunidade' });
    expect(within(dialog).getByText(/Remover Cliente 100 do pipeline\?/)).toBeInTheDocument();
  }, 10000);
});
