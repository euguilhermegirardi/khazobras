import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { RentabilidadeSerieMes } from '@/interfaces/rentabilidade';
import { renderApp } from '@/test/helpers';
import { mesRentabilidade, ROTA_RENTABILIDADE, rentabilidade, rentabilidadeApi } from '@/test/rentabilidade';
import { server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const MESES = 120;

/** 120 meses a partir de jan/2016; receita 1.000, custo 1.200 por mês (margem negativa constante). */
const serie = (): RentabilidadeSerieMes[] =>
  Array.from({ length: MESES }, (_, i) => {
    const ano = 2016 + Math.floor(i / 12);
    const mes = String((i % 12) + 1).padStart(2, '0');
    return mesRentabilidade({
      mes: `${ano}-${mes}-01`,
      receitaMedida: 1000,
      custoReal: 1200,
      margem: -200,
      receitaMedidaAcumulada: 1000 * (i + 1),
      custoRealAcumulado: 1200 * (i + 1),
      margemAcumulada: -200 * (i + 1),
    });
  });

const cheia = () => rentabilidade({ serieMensal: serie(), truncado: true, limiteMeses: MESES });

describe('Rentabilidade - série cheia (120 meses, truncado)', () => {
  it('mostra o aviso de truncado e descreve o gráfico do primeiro ao último mês', async () => {
    server.use(...rentabilidadeApi(cheia()).handlers);
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    const grafico = await screen.findByRole('img', { name: /Gráfico de receita medida/ }, { timeout: 8000 });
    const rotulo = (grafico.getAttribute('aria-label') ?? '').replace(/\u00a0/g, ' ');
    expect(rotulo).toContain('de Jan/16 a Dez/25');
    expect(rotulo).toContain('margem -R$ 24.000,00');
    expect(screen.getByText(/série mensal foi limitada/i)).toBeInTheDocument();
  }, 10000);

  it('aba Tabela: 120 linhas, primeira e última certas, margens negativas em vermelho', async () => {
    server.use(...rentabilidadeApi(cheia()).handlers);
    renderApp(ROTA_RENTABILIDADE, 'Master');

    const aba = await screen.findByRole('tab', { name: 'Tabela' }, { timeout: 8000 });
    const usuario = userEvent.setup({ pointerEventsCheck: 0, delay: null });
    await usuario.click(aba);

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(MESES);
    expect(linhas[0]?.textContent).toContain('Janeiro de 2016');
    expect(linhas[MESES - 1]?.textContent).toContain('Dezembro de 2025');
    const celulasDaUltima = within(linhas[MESES - 1] as HTMLElement).getAllByRole('cell', { hidden: true });
    expect(celulasDaUltima).toHaveLength(7);
    expect(celulasDaUltima[3]).toHaveClass('text-danger');
    expect(celulasDaUltima[6]).toHaveClass('text-danger');
    expect((celulasDaUltima[6]?.textContent ?? '').replace(/\u00a0/g, ' ')).toBe('-R$ 24.000,00');
  }, 10000);

  it('aba Acumulado com 120 pontos continua com a legenda de 3 séries', async () => {
    server.use(...rentabilidadeApi(cheia()).handlers);
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    const aba = await screen.findByRole('tab', { name: 'Acumulado' }, { timeout: 8000 });
    await userEvent.setup({ pointerEventsCheck: 0, delay: null }).click(aba);

    const legenda = await screen.findByRole('list', { name: 'Legenda do gráfico' });
    expect(legenda.querySelectorAll('li')).toHaveLength(3);
  }, 10000);
});
