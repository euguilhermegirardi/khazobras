import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { kpis, kpisApi, kpisVazio, OBRA_ID, ROTA_KPIS, ROTULO_FORMULAS } from '@/test/kpis';

/** Bloco do KPI (o `<div>` que tem o rótulo, o valor e a dica). */
const kpi = (rotulo: string) => {
  const bloco = screen.getByText(rotulo, { selector: 'p' }).parentElement;
  if (!bloco) throw new Error(`KPI "${rotulo}" sem bloco`);
  return bloco;
};

const norm = (texto: string | null | undefined) => (texto ?? '').replace(/\u00a0/g, ' ');

describe('KPIs - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)('%s entra, vê o título "KPIs" e o rótulo das fórmulas', async (role) => {
    const api = kpisApi();
    server.use(...api.handlers);
    renderApp(ROTA_KPIS, role);

    expect(await screen.findByRole('heading', { level: 1, name: 'KPIs' })).toBeInTheDocument();
    expect(await screen.findByText(ROTULO_FORMULAS)).toBeInTheDocument();
    expect(api.autorizacoes.every((a) => a.startsWith('Bearer '))).toBe(true);
  });

  it('Cliente vai para "Sem permissão" e nenhuma chamada é feita', async () => {
    const api = kpisApi();
    server.use(...api.handlers);
    renderApp(ROTA_KPIS, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByText('Custo real (AC)')).not.toBeInTheDocument();
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });
});

describe('KPIs - conteúdo', () => {
  it('mostra SPI, CPI, desvios, apoio, rótulo das fórmulas e avisos do backend', async () => {
    const api = kpisApi(kpis({ avisos: ['Avanço real baseado em poucas etapas.'] }));
    server.use(...api.handlers);
    renderApp(ROTA_KPIS, 'Admin');

    await screen.findByText(ROTULO_FORMULAS);
    expect(screen.getByText('Avanço real baseado em poucas etapas.')).toBeInTheDocument();
    expect(kpi('SPI (prazo)').textContent).toContain('0,90');
    expect(kpi('SPI (prazo)').textContent).toContain('Atrasado');
    expect(kpi('CPI (custo)').textContent).toContain('0,90');
    expect(kpi('CPI (custo)').textContent).toContain('Acima do orçamento');
    expect(norm(kpi('Desvio de prazo').textContent)).toContain('+40 dias');
    expect(kpi('Desvio de prazo').textContent).toContain('atrasado 40 dias');
    expect(norm(kpi('Desvio de custo').textContent)).toContain('+R$ 6.000,00');
    expect(kpi('Avanço planejado × real').textContent).toContain('60,0% × 54,0%');
    expect(norm(kpi('Valor agregado (EV)').textContent)).toContain('R$ 54.000,00');
    expect(norm(kpi('Custo real (AC)').textContent)).toContain('R$ 60.000,00');
    expect(norm(kpi('Valor contratado').textContent)).toContain('R$ 100.000,00');
    expect(kpi('Início e fim previstos').textContent).toContain('05/01/2026');
    expect(kpi('Fim projetado').textContent).toContain('10/03/2027');
    expect(screen.getByText(/o passado é estimado/i)).toBeInTheDocument();
    expect(screen.queryByText(/qualidade/i)).not.toBeInTheDocument();
  });

  it('SPI/CPI nulos e desvio de prazo nulo viram "n/d", nunca zero; truncado sem aviso usa a mensagem local', async () => {
    const base = kpis();
    const api = kpisApi(
      kpis({
        truncado: true,
        prazo: { ...base.prazo, spi: null, desvioPrazoDias: null, fimProjetado: null },
        custo: { ...base.custo, cpi: null },
      }),
    );
    server.use(...api.handlers);
    renderApp(ROTA_KPIS, 'Admin');

    await screen.findByText(ROTULO_FORMULAS);
    expect(within(kpi('SPI (prazo)')).getByText('n/d')).toBeInTheDocument();
    expect(within(kpi('CPI (custo)')).getByText('n/d')).toBeInTheDocument();
    expect(within(kpi('Desvio de prazo')).getByText('n/d')).toBeInTheDocument();
    expect(within(kpi('Fim projetado')).getByText('n/d')).toBeInTheDocument();
    expect(screen.getByText(/série mensal foi limitada/i)).toBeInTheDocument();
  });

  it('usa a reserva local das fórmulas quando o backend manda o rótulo vazio', async () => {
    server.use(...kpisApi(kpis({ rotuloFormulas: null })).handlers);
    renderApp(ROTA_KPIS, 'Admin');

    expect(await screen.findByText(/Fórmulas provisórias: SPI = avanço real/)).toBeInTheDocument();
  });

  it('a aba Tabela mostra o ponto de hoje com a data e "n/d" nos valores nulos', async () => {
    server.use(...kpisApi().handlers);
    renderApp(ROTA_KPIS, 'Admin');

    await userEvent.click(await screen.findByRole('tab', { name: 'Tabela' }));
    const tabela = await screen.findByRole('table');
    expect(
      within(tabela)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual(['Mês', 'Planejado', 'Real', 'SPI', 'Valor agregado', 'Custo acumulado', 'CPI']);
    expect(within(tabela).getByText('Hoje (20/10/2026)')).toBeInTheDocument();
    expect(within(tabela).getByText('Agosto de 2026')).toBeInTheDocument();
    // Mês sem SPI (linha de outubro) e mês futuro: "n/d", nunca 0.
    expect(within(tabela).getAllByText('n/d').length).toBeGreaterThanOrEqual(6);
  });

  it('o gráfico tem resumo acessível e legenda com SPI, CPI e a referência 1,00', async () => {
    server.use(...kpisApi().handlers);
    renderApp(ROTA_KPIS, 'Admin');

    const grafico = await screen.findByRole('img', { name: /Gráfico de SPI e CPI por mês/ });
    expect(grafico).toHaveAttribute('aria-label', expect.stringContaining('Em Hoje: SPI 0,90, CPI 0,90'));
    const legenda = screen.getByRole('list', { name: 'Legenda do gráfico' });
    expect(
      within(legenda)
        .getAllByRole('listitem')
        .map((i) => i.textContent),
    ).toEqual(['SPI', 'CPI', 'Referência 1,00']);
  });

  it('obra sem etapas: KPIs ficam e o card dá lugar a "Sem etapas ainda"', async () => {
    server.use(...kpisApi(kpisVazio()).handlers);
    renderApp(ROTA_KPIS, 'Admin');

    expect(await screen.findByText('Sem etapas ainda')).toBeInTheDocument();
    expect(within(kpi('SPI (prazo)')).getByText('n/d')).toBeInTheDocument();
    expect(screen.queryByText('Evolução do SPI e do CPI')).not.toBeInTheDocument();
  });
});

describe('KPIs - estados de erro', () => {
  it('erro 500 mostra o código do suporte e "Tentar novamente"', async () => {
    server.use(
      http.get(`${API}/obras/:obraId/kpis`, () =>
        HttpResponse.json({ requestId: 'req-kpis-1', message: 'Erro interno' }, { status: 500 }),
      ),
    );
    renderApp(ROTA_KPIS, 'Admin');

    expect(await screen.findByText(/Código para o suporte: req-kpis-1/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(screen.queryByText('Custo real (AC)')).not.toBeInTheDocument();
  });
});

describe('KPIs - menu e isolamento do cliente', () => {
  it('o item fica entre Rentabilidade e Relatório fotográfico e o cliente não o tem', () => {
    const rotulos = ADMIN_NAV.obra.map((i) => i.label);
    const i = rotulos.indexOf('KPIs');

    expect(rotulos[i - 1]).toBe('Rentabilidade');
    expect(rotulos[i + 1]).toBe('Relatório fotográfico');
    expect(ADMIN_NAV.obra[i]?.to).toBe('/admin/obras/:obraId/kpis');
    expect(ADMIN_NAV.obra[i]?.roles).toBeUndefined();
    expect(CLIENT_NAV.obra.some((item) => /kpi/i.test(item.label + item.to))).toBe(false);
  });

  it('na tela o item "KPIs" está ativo e aponta para a obra aberta', async () => {
    server.use(...kpisApi().handlers);
    renderApp(ROTA_KPIS, 'Admin');

    const nav = await screen.findByRole('navigation', { name: 'Navegação principal' });
    const link = within(nav).getByRole('link', { name: 'KPIs' });
    expect(link).toHaveAttribute('href', `/admin/obras/${OBRA_ID}/kpis`);
    expect(link).toHaveAttribute('aria-current', 'page');
  });

  it('nenhum arquivo fora do módulo KPIs, da rota e do menu admin importa os tipos ou chama o endpoint de KPIs', () => {
    const fontes = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}', '!/src/test/**'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const permitidos = [
      '/src/modules/kpis/',
      '/src/interfaces/kpis.ts',
      '/src/routes/AppRoutes.tsx',
      '/src/layouts/navigation.ts',
    ];
    const infratores = Object.entries(fontes)
      .filter(([caminho]) => !permitidos.some((p) => caminho.startsWith(p)))
      .filter(([, conteudo]) => /interfaces\/kpis|modules\/kpis|\/kpis`/.test(conteudo))
      .map(([caminho]) => caminho);

    expect(Object.keys(fontes).length).toBeGreaterThan(50);
    expect(infratores).toEqual([]);
  });
});
