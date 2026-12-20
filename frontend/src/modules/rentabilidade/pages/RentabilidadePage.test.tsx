import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, CLIENT_NAV } from '@/layouts/navigation';
import { renderApp } from '@/test/helpers';
import {
  OBRA_ID,
  ROTA_RENTABILIDADE,
  ROTULO_FORMULAS,
  rentabilidade,
  rentabilidadeApi,
  rentabilidadeVazia,
} from '@/test/rentabilidade';
import { server } from '@/test/server';

/** Bloco do KPI (o `<div>` que tem o rótulo, o valor e a dica). */
const kpi = (rotulo: string) => {
  const bloco = screen.getByText(rotulo, { selector: 'p' }).parentElement;
  if (!bloco) throw new Error(`KPI "${rotulo}" sem bloco`);
  return bloco;
};

const norm = (texto: string | null | undefined) => (texto ?? '').replace(/\u00a0/g, ' ');

describe('Rentabilidade - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)('%s entra, vê o título e o rótulo das fórmulas', async (role) => {
    const api = rentabilidadeApi();
    server.use(...api.handlers);
    renderApp(ROTA_RENTABILIDADE, role);

    expect(await screen.findByRole('heading', { level: 1, name: 'Rentabilidade' })).toBeInTheDocument();
    expect(await screen.findByText(ROTULO_FORMULAS)).toBeInTheDocument();
    expect(api.autorizacoes.every((a) => a.startsWith('Bearer '))).toBe(true);
  });

  it('Cliente vai para "Sem permissão" e nenhuma chamada é feita', async () => {
    const api = rentabilidadeApi();
    server.use(...api.handlers);
    renderApp(ROTA_RENTABILIDADE, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByText('Custo real')).not.toBeInTheDocument();
    expect(screen.queryByText('Margem')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });
});

describe('Rentabilidade - conteúdo', () => {
  it('mostra os KPIs, o rótulo das fórmulas e os avisos do backend', async () => {
    const api = rentabilidadeApi(rentabilidade({ avisos: ['Projeção instável: avanço abaixo de 10%.'] }));
    server.use(...api.handlers);
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    await screen.findByText(ROTULO_FORMULAS);
    expect(screen.getByText('Projeção instável: avanço abaixo de 10%.')).toBeInTheDocument();
    expect(norm(kpi('Receita medida').textContent)).toContain('R$ 50.000,00');
    expect(norm(kpi('Custo real').textContent)).toContain('R$ 30.000,00');
    expect(norm(kpi('Margem').textContent)).toContain('R$ 20.000,00');
    expect(norm(kpi('Margem').textContent)).toContain('40,0%');
    expect(norm(kpi('Saldo a medir').textContent)).toContain('R$ 50.000,00');
    expect(norm(kpi('Recebido').textContent)).toContain('R$ 30.000,00');
  });

  it('valores nulos viram "n/d", nunca zero, e saldo negativo vira "Medido acima do contratado"', async () => {
    const base = rentabilidade();
    const api = rentabilidadeApi(
      rentabilidade({
        receita: { ...base.receita, valorRecebido: null, saldoAMedir: -1500 },
        margem: { margemReais: -2000, margemPercentual: null, margemDeCaixaReais: null },
      }),
    );
    server.use(...api.handlers);
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    await screen.findByText(ROTULO_FORMULAS);
    expect(within(kpi('Recebido')).getByText('n/d')).toBeInTheDocument();
    expect(within(kpi('Margem de caixa')).getByText('n/d')).toBeInTheDocument();
    expect(norm(kpi('Medido acima do contratado').textContent)).toContain('R$ 1.500,00');
    expect(kpi('Margem').textContent).toContain('n/d');
  });

  it('obra sem movimento mostra "Sem lançamentos nem medições ainda"', async () => {
    const api = rentabilidadeApi(rentabilidadeVazia());
    server.use(...api.handlers);
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    expect(await screen.findByText('Sem lançamentos nem medições ainda')).toBeInTheDocument();
  });
});

describe('Rentabilidade - menu', () => {
  it('o item fica entre Contratos e KPIs (que vem antes de Relatório fotográfico) e o cliente não o tem', () => {
    const rotulos = ADMIN_NAV.obra.map((i) => i.label);
    const i = rotulos.indexOf('Rentabilidade');

    expect(rotulos[i - 1]).toBe('Contratos');
    expect(rotulos[i + 1]).toBe('KPIs');
    expect(rotulos[i + 2]).toBe('Relatório fotográfico');
    expect(ADMIN_NAV.obra[i]?.to).toBe('/admin/obras/:obraId/rentabilidade');
    expect(ADMIN_NAV.obra[i]?.roles).toBeUndefined();
    expect(CLIENT_NAV.obra.some((item) => /rentabilidade/i.test(item.label + item.to))).toBe(false);
  });

  it('na tela o item "Rentabilidade" está ativo e aponta para a obra aberta', async () => {
    server.use(...rentabilidadeApi().handlers);
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    const nav = await screen.findByRole('navigation', { name: 'Navegação principal' });
    const link = within(nav).getByRole('link', { name: 'Rentabilidade' });
    expect(link).toHaveAttribute('href', `/admin/obras/${OBRA_ID}/rentabilidade`);
    expect(link).toHaveAttribute('aria-current', 'page');
  });
});
