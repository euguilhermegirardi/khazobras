import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { KpisMes } from '@/interfaces/kpis';
import { renderApp } from '@/test/helpers';
import { kpis, kpisApi, mesKpis, ROTA_KPIS } from '@/test/kpis';
import { server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const MESES = 120;

/** 120 meses a partir de jan/2016, SPI 0,90 e CPI 1,10 em todos; o ponto de hoje (último) é dez/2025 com a data de hoje. */
const serie = (): KpisMes[] =>
  Array.from({ length: MESES }, (_, i) => {
    const ano = 2016 + Math.floor(i / 12);
    const mes = String((i % 12) + 1).padStart(2, '0');
    const ultimo = i === MESES - 1;
    return mesKpis({
      mes: ultimo ? `${ano}-${mes}-20` : `${ano}-${mes}-01`,
      avancoPlanejado: 50,
      avancoReal: 45,
      spi: 0.9,
      custoRealAcumulado: 1000 * (i + 1),
      valorAgregado: 1100 * (i + 1),
      cpi: 1.1,
    });
  });

const cheia = () =>
  kpis({
    hoje: '2025-12-20',
    serieMensal: serie(),
    truncado: true,
    limiteMeses: MESES,
    avisos: ['A série mensal foi limitada a 120 meses.'],
  });

describe('KPIs - série cheia (120 meses, truncado)', () => {
  it('mostra o aviso do backend e descreve o gráfico do primeiro mês até hoje', async () => {
    server.use(...kpisApi(cheia()).handlers);
    renderApp(ROTA_KPIS, 'Admin');

    const grafico = await screen.findByRole('img', { name: /Gráfico de SPI e CPI por mês/ }, { timeout: 8000 });
    const rotulo = grafico.getAttribute('aria-label') ?? '';
    expect(rotulo).toContain('de Jan/16 a Hoje');
    expect(rotulo).toContain('Em Hoje: SPI 0,90, CPI 1,10');
    expect(screen.getByText('A série mensal foi limitada a 120 meses.')).toBeInTheDocument();
    expect(screen.queryByText(/os totais continuam completos/)).not.toBeInTheDocument();
  }, 10000);

  it('truncado sem aviso do backend usa a mensagem local mesmo com a série cheia', async () => {
    server.use(...kpisApi({ ...cheia(), avisos: [] }).handlers);
    renderApp(ROTA_KPIS, 'Master');

    expect(await screen.findByText(/série mensal foi limitada/i, {}, { timeout: 8000 })).toBeInTheDocument();
  }, 10000);

  it('aba Tabela: 120 linhas, primeira e última certas, última marcada como "Hoje" e valores em pt-BR', async () => {
    server.use(...kpisApi(cheia()).handlers);
    renderApp(ROTA_KPIS, 'Admin');

    const aba = await screen.findByRole('tab', { name: 'Tabela' }, { timeout: 8000 });
    await userEvent.setup({ pointerEventsCheck: 0, delay: null }).click(aba);

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(MESES);
    expect(linhas[0]?.textContent).toContain('Janeiro de 2016');
    expect(linhas[MESES - 1]?.textContent).toContain('Hoje (20/12/2025)');
    const celulas = within(linhas[MESES - 1] as HTMLElement).getAllByRole('cell', { hidden: true });
    expect(celulas).toHaveLength(7);
    expect(celulas[3]).toHaveTextContent('0,90');
    expect(celulas[6]).toHaveTextContent('1,10');
    expect((celulas[5]?.textContent ?? '').replace(/\u00a0/g, ' ')).toBe('R$ 120.000,00');
  }, 10000);

  it('aba Gráfico com 120 pontos mantém a legenda de 3 itens (SPI, CPI e referência)', async () => {
    server.use(...kpisApi(cheia()).handlers);
    renderApp(ROTA_KPIS, 'Admin');

    const legenda = await screen.findByRole('list', { name: 'Legenda do gráfico' }, { timeout: 8000 });
    expect(legenda.querySelectorAll('li')).toHaveLength(3);
  }, 10000);
});
