import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { Rdo } from '@/interfaces/rdo';
import { renderApp } from '@/test/helpers';
import { rdo, rdoApi, rdoId, resumoDe, ROTA } from '@/test/rdo';
import { API, server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 100;
const dia = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const CLIMAS = ['Sol', 'Nublado', 'Chuva', 'ChuvaForte'] as const;
const CONDICOES = ['Normal', 'Parcial', 'Paralisado'] as const;

const cem: Rdo[] = Array.from({ length: TOTAL }, (_, i) =>
  rdo({
    id: rdoId(i + 1),
    data: dia(i),
    climaManha: CLIMAS[i % 4]!,
    climaTarde: CLIMAS[(i + 1) % 4]!,
    condicaoTrabalho: CONDICOES[i % 3]!,
    servicosExecutados: `Serviço ${String(i).padStart(3, '0')} ${'texto '.repeat(60)}`,
    ocorrencias: i % 2 === 0 ? 'Ocorrência.' : null,
  }),
);

const trintaFuncoes = Array.from({ length: 30 }, (_, i) => ({
  funcao: `Função ${String(i + 1).padStart(2, '0')}`,
  quantidade: i + 1,
}));
const comTrintaFuncoes = rdo({
  id: rdoId(500),
  equipe: trintaFuncoes,
  totalPessoas: trintaFuncoes.reduce((total, e) => total + e.quantidade, 0),
});

describe('RDO - lista cheia', () => {
  it('100 RDOs numa resposta: uma linha cada, resumo truncado, indicador só nos que têm ocorrências e botões por linha', async () => {
    // Pior caso do backend: página de 100 (o máximo aceito). A tela pede 20, mas deve aguentar renderizar 100.
    server.use(
      http.get(`${API}/obras/:obraId/rdo`, () =>
        HttpResponse.json({
          totalItems: TOTAL,
          pageIndex: 0,
          pageSize: 100,
          items: cem.map(resumoDe),
        }),
      ),
    );
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Serviço 000');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Serviço 099');
    expect(tabela.querySelectorAll('button[aria-label^="Ver RDO de "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('button[aria-label^="Editar RDO de "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('button[aria-label^="Remover RDO de "]')).toHaveLength(TOTAL);
    expect(Array.from(linhas).filter((l) => l.textContent?.includes('Com ocorrências'))).toHaveLength(TOTAL / 2);
    // O resumo vem truncado em 200 caracteres pelo backend e termina em reticências.
    expect(linhas[0]?.querySelector('td[title$="…"]')).not.toBeNull();
  }, 10000);

  it('equipe de 30 funções: o detalhe lista as 30 com o total somado', async () => {
    server.use(...rdoApi([comTrintaFuncoes]).handlers);
    renderApp(ROTA, 'Admin');

    await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Ver RDO de 18/12/2026' }));

    const dialog = await screen.findByRole('dialog', { name: 'RDO de 18/12/2026' });
    const tabelaEquipe = await within(dialog).findByRole('table');
    expect(tabelaEquipe.querySelectorAll('tbody tr')).toHaveLength(30);
    expect(tabelaEquipe.querySelector('tfoot')).toHaveTextContent('Total de pessoas465');
  }, 10000);

  it('equipe de 30 funções: a edição abre com as 30 linhas, "Adicionar função" travado, e o PUT leva as 30', async () => {
    const api = rdoApi([comTrintaFuncoes]);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Editar RDO de 18/12/2026' }));

    const dialog = await screen.findByRole('dialog', { name: 'Editar RDO' });
    await waitFor(() => expect(dialog.querySelectorAll('input[aria-label^="Função da linha "]')).toHaveLength(30));
    expect(within(dialog).getByRole('button', { name: 'Adicionar função' })).toBeDisabled();
    expect(within(dialog).getByText('Limite de 30 funções atingido.')).toBeInTheDocument();
    expect(within(dialog).getByText('Total de pessoas:').nextElementSibling).toHaveTextContent('465');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.id).toBe(rdoId(500));
    expect(api.puts[0]?.body.equipe).toEqual(trintaFuncoes);
  }, 10000);
});
