import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KpisMes } from '@/interfaces/kpis';
import { renderApp } from '@/test/helpers';
import { kpis, kpisApi, mesKpis, ROTA_KPIS } from '@/test/kpis';
import { server } from '@/test/server';

/**
 * Robustez do gráfico em jsdom (ReferenceLine em 1,00 com `extendDomain`, ReferenceDot de "hoje", `domain=['auto','auto']`):
 * série toda nula, um único ponto, valores iguais e "hoje" ausente não podem quebrar a tela. O jsdom não mede layout, e o
 * ResponsiveContainer do Recharts não desenha com largura 0: aqui o ResizeObserver devolve 800x280 para o gráfico aparecer.
 */
class ResizeObserverMedido {
  private readonly callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }
  observe(alvo: Element) {
    const entrada = { target: alvo, contentRect: { width: 800, height: 280 } } as unknown as ResizeObserverEntry;
    this.callback([entrada], this as unknown as ResizeObserver);
  }
  unobserve() {}
  disconnect() {}
}

const nulo = (mes: string, over: Partial<KpisMes> = {}): KpisMes =>
  mesKpis({
    mes,
    avancoPlanejado: null,
    avancoReal: null,
    spi: null,
    valorAgregado: null,
    cpi: null,
    ...over,
  });

let erros: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverMedido);
  erros = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Abre a tela e espera o SVG do Recharts (não só o contêiner) existir. */
const abrir = async (serieMensal: KpisMes[], hoje = '2026-10-20') => {
  server.use(...kpisApi(kpis({ serieMensal, hoje })).handlers);
  renderApp(ROTA_KPIS, 'Admin');
  const grafico = await screen.findByRole('img', { name: /Gráfico de SPI e CPI por mês/ });
  await waitFor(() => expect(grafico.querySelector('.recharts-surface')).not.toBeNull());
  return grafico;
};

const linhasDeReferencia = (grafico: HTMLElement) => grafico.querySelectorAll('.recharts-reference-line').length;
const pontosDeHoje = (grafico: HTMLElement) => grafico.querySelectorAll('.recharts-reference-dot').length;

describe('KPIs - gráfico em casos de borda', () => {
  it('série de exemplo: linha em 1,00, linha vertical de hoje e um marcador por série', async () => {
    const grafico = await abrir(kpis().serieMensal);

    expect(linhasDeReferencia(grafico)).toBe(2);
    expect(pontosDeHoje(grafico)).toBe(2);
    expect(grafico.querySelectorAll('.recharts-line')).toHaveLength(2);
    expect(erros).not.toHaveBeenCalled();
  });

  it('série toda nula: renderiza sem erro, com a referência 1,00, sem marcadores e sem alerta', async () => {
    const grafico = await abrir([nulo('2026-09-01'), nulo('2026-10-20'), nulo('2026-11-01')]);

    expect(grafico).toHaveAttribute('aria-label', expect.stringContaining('Em Hoje: SPI n/d, CPI n/d'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(linhasDeReferencia(grafico)).toBeGreaterThanOrEqual(1);
    expect(pontosDeHoje(grafico)).toBe(0);
    expect(erros).not.toHaveBeenCalled();
  });

  it('um único ponto (só hoje): renderiza, com os dois marcadores de hoje', async () => {
    const grafico = await abrir([mesKpis({ mes: '2026-10-20', spi: 0.9, cpi: 1.1 })]);

    expect(grafico).toHaveAttribute('aria-label', expect.stringContaining('de Hoje a Hoje'));
    expect(grafico).toHaveAttribute('aria-label', expect.stringContaining('SPI 0,90, CPI 1,10'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(pontosDeHoje(grafico)).toBe(2);
    expect(erros).not.toHaveBeenCalled();
  });

  it('um único ponto que não é hoje: renderiza sem marcador de hoje', async () => {
    const grafico = await abrir([mesKpis({ mes: '2026-08-01', spi: 0.95, cpi: 1.05 })]);

    expect(grafico).toHaveAttribute('aria-label', expect.stringContaining('Em Ago/26: SPI 0,95, CPI 1,05'));
    expect(pontosDeHoje(grafico)).toBe(0);
    expect(erros).not.toHaveBeenCalled();
  });

  it('valores todos iguais a 1,00 (eixo Y sem amplitude): renderiza sem erro e a referência continua visível', async () => {
    const igual = { spi: 1, cpi: 1 };
    const grafico = await abrir([
      mesKpis({ mes: '2026-08-01', ...igual }),
      mesKpis({ mes: '2026-09-01', ...igual }),
      mesKpis({ mes: '2026-10-20', ...igual }),
    ]);

    expect(grafico).toHaveAttribute('aria-label', expect.stringContaining('SPI 1,00, CPI 1,00'));
    expect(linhasDeReferencia(grafico)).toBe(2);
    expect(pontosDeHoje(grafico)).toBe(2);
    expect(erros).not.toHaveBeenCalled();
  });

  it('valores todos iguais e longe de 1,00 (a linha em 1,00 estende o domínio): renderiza sem erro', async () => {
    const grafico = await abrir([
      mesKpis({ mes: '2026-08-01', spi: 0.4, cpi: 0.4 }),
      mesKpis({ mes: '2026-10-20', spi: 0.4, cpi: 0.4 }),
    ]);

    expect(linhasDeReferencia(grafico)).toBe(2);
    expect(pontosDeHoje(grafico)).toBe(2);
    expect(erros).not.toHaveBeenCalled();
  });

  it('hoje só com SPI (CPI nulo): só um marcador de hoje', async () => {
    const grafico = await abrir([mesKpis({ mes: '2026-09-01' }), mesKpis({ mes: '2026-10-20', spi: 0.8, cpi: null })]);

    expect(pontosDeHoje(grafico)).toBe(1);
    expect(grafico).toHaveAttribute('aria-label', expect.stringContaining('SPI 0,80, CPI n/d'));
    expect(erros).not.toHaveBeenCalled();
  });

  it('data de hoje que não está na série: sem marcador nem linha de hoje, o resumo usa o último ponto', async () => {
    const grafico = await abrir(
      [mesKpis({ mes: '2026-08-01' }), mesKpis({ mes: '2026-09-01', spi: 0.7, cpi: 0.8 })],
      '2026-12-31',
    );

    expect(grafico).toHaveAttribute('aria-label', expect.stringContaining('Em Set/26: SPI 0,70, CPI 0,80'));
    expect(pontosDeHoje(grafico)).toBe(0);
    expect(linhasDeReferencia(grafico)).toBe(1);
    expect(erros).not.toHaveBeenCalled();
  });

  it('série toda nula na aba Tabela: as células de índice, avanço e valor agregado são "n/d", nunca 0', async () => {
    await abrir([nulo('2026-09-01'), nulo('2026-10-20')]);

    await userEvent.click(screen.getByRole('tab', { name: 'Tabela' }));
    const tabela = await screen.findByRole('table');
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(2);
    for (const linha of Array.from(linhas)) {
      const celulas = within(linha as HTMLElement).getAllByRole('cell');
      // Planejado, Real, SPI, Valor agregado, CPI
      for (const i of [1, 2, 3, 4, 6]) expect(celulas[i]).toHaveTextContent(/^n\/d$/);
    }
  });
});
