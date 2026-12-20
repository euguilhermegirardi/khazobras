import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { KpisResponse } from '@/interfaces/kpis';
import { renderApp } from '@/test/helpers';
import { kpis, kpisApi, ROTA_KPIS, ROTULO_FORMULAS } from '@/test/kpis';
import { server } from '@/test/server';

/** Bloco do KPI (o `<div>` que tem o rótulo, o valor e a dica). */
const kpi = (rotulo: string) => {
  const bloco = screen.getByText(rotulo, { selector: 'p' }).parentElement;
  if (!bloco) throw new Error(`KPI "${rotulo}" sem bloco`);
  return bloco;
};

/** O valor é o segundo `<p>` do bloco; a dica, o terceiro. */
const valor = (rotulo: string) => kpi(rotulo).querySelectorAll('p')[1] as HTMLElement;
const dica = (rotulo: string) => kpi(rotulo).querySelectorAll('p')[2]?.textContent ?? '';
const norm = (texto: string | null | undefined) => (texto ?? '').replace(/\u00a0/g, ' ');

const MENOS = '\u2212';

const comPrazo = (parcial: Partial<KpisResponse['prazo']>): KpisResponse => {
  const base = kpis();
  return kpis({ prazo: { ...base.prazo, ...parcial } });
};
const comCusto = (parcial: Partial<KpisResponse['custo']>): KpisResponse => {
  const base = kpis();
  return kpis({ custo: { ...base.custo, ...parcial } });
};

const abrir = async (resposta: KpisResponse) => {
  server.use(...kpisApi(resposta).handlers);
  renderApp(ROTA_KPIS, 'Admin');
  await screen.findByText(ROTULO_FORMULAS);
};

describe('KPIs - SPI: formato, rótulo e cor', () => {
  it.each([
    [1.2, '1,20', 'Adiantado', 'text-success'],
    [1.01, '1,01', 'Adiantado', 'text-success'],
    [1, '1,00', 'No prazo', 'text-success'],
    [0.99, '0,99', 'Atrasado', 'text-warning'],
    [0.9, '0,90', 'Atrasado', 'text-warning'],
    [0.89, '0,89', 'Atrasado', 'text-danger'],
    [0.05, '0,05', 'Atrasado', 'text-danger'],
    [0, '0,00', 'Atrasado', 'text-danger'],
    [null, 'n/d', 'Sem avanço planejado ainda', 'text-muted-foreground'],
  ])('SPI %s mostra "%s", "%s" e cor %s', async (spi, texto, rotulo, cor) => {
    await abrir(comPrazo({ spi }));

    expect(valor('SPI (prazo)')).toHaveTextContent(new RegExp(`^${texto}$`));
    expect(valor('SPI (prazo)')).toHaveClass(cor);
    expect(dica('SPI (prazo)')).toBe(rotulo);
  });

  it('só o SPI exatamente 1,00 diz "No prazo"; 1,01 e 0,99 não', async () => {
    await abrir(comPrazo({ spi: 0.99 }));
    expect(dica('SPI (prazo)')).not.toBe('No prazo');
  });
});

describe('KPIs - CPI: formato, rótulo e cor', () => {
  it.each([
    [1.5, '1,50', 'Dentro do orçamento', 'text-success'],
    [1, '1,00', 'Dentro do orçamento', 'text-success'],
    [0.95, '0,95', 'Acima do orçamento', 'text-warning'],
    [0.9, '0,90', 'Acima do orçamento', 'text-warning'],
    [0.7, '0,70', 'Acima do orçamento', 'text-danger'],
    [null, 'n/d', 'Sem custo lançado ainda', 'text-muted-foreground'],
  ])('CPI %s mostra "%s", "%s" e cor %s', async (cpi, texto, rotulo, cor) => {
    await abrir(comCusto({ cpi }));

    expect(valor('CPI (custo)')).toHaveTextContent(new RegExp(`^${texto}$`));
    expect(valor('CPI (custo)')).toHaveClass(cor);
    expect(dica('CPI (custo)')).toBe(rotulo);
  });
});

describe('KPIs - desvio de prazo', () => {
  it.each([
    [40, '+40 dias', 'atrasado 40 dias', 'text-danger'],
    [1, '+1 dia', 'atrasado 1 dia', 'text-danger'],
    [-3, `${MENOS}3 dias`, 'adiantado 3 dias', 'text-success'],
    [-1, `${MENOS}1 dia`, 'adiantado 1 dia', 'text-success'],
    [0, '0 dias', 'No prazo', 'text-muted-foreground'],
    [null, 'n/d', 'Sem data prevista ou sem avanço para projetar', 'text-muted-foreground'],
  ])('desvio %s mostra "%s", "%s" e cor %s', async (dias, texto, rotulo, cor) => {
    await abrir(comPrazo({ desvioPrazoDias: dias }));

    expect(norm(valor('Desvio de prazo').textContent)).toBe(texto);
    expect(valor('Desvio de prazo')).toHaveClass(cor);
    expect(dica('Desvio de prazo')).toBe(rotulo);
  });
});

describe('KPIs - desvio de custo', () => {
  it.each([
    [6000, '+R$ 6.000,00', 'Acima do previsto para o avanço', 'text-danger'],
    [0.5, '+R$ 0,50', 'Acima do previsto para o avanço', 'text-danger'],
    [-2500.5, `${MENOS}R$ 2.500,50`, 'Abaixo do previsto para o avanço', 'text-success'],
    [0, 'R$ 0,00', 'Custo real = valor agregado', 'text-muted-foreground'],
  ])('desvio %s mostra "%s", "%s" e cor %s', async (reais, texto, rotulo, cor) => {
    await abrir(comCusto({ desvioCusto: reais }));

    expect(norm(valor('Desvio de custo').textContent)).toBe(texto);
    expect(valor('Desvio de custo')).toHaveClass(cor);
    expect(dica('Desvio de custo')).toBe(rotulo);
  });
});

describe('KPIs - linha de apoio e nulos', () => {
  it('início/fim previstos e fim projetado nulos viram "n/d", nunca zero nem data inválida', async () => {
    await abrir(comPrazo({ inicioPrevisto: null, fimPrevisto: null, fimProjetado: null }));

    expect(norm(valor('Início e fim previstos').textContent)).toBe('n/d – n/d');
    expect(valor('Fim projetado')).toHaveTextContent(/^n\/d$/);
    expect(screen.queryByText(/Invalid|NaN/)).not.toBeInTheDocument();
  });

  it('só o início previsto nulo mostra "n/d" no lugar dele e a data do fim', async () => {
    await abrir(comPrazo({ inicioPrevisto: null }));

    expect(norm(valor('Início e fim previstos').textContent)).toBe('n/d – 29/01/2027');
  });

  it('mostra as 6 peças de apoio com valores formatados em pt-BR', async () => {
    await abrir(kpis());

    expect(norm(valor('Avanço planejado × real').textContent)).toBe('60,0% × 54,0%');
    expect(dica('Avanço planejado × real')).toBe(`${MENOS}6,0 p.p. (real ${MENOS} planejado)`);
    expect(norm(valor('Valor agregado (EV)').textContent)).toBe('R$ 54.000,00');
    expect(norm(valor('Custo real (AC)').textContent)).toBe('R$ 60.000,00');
    expect(norm(valor('Valor contratado').textContent)).toBe('R$ 100.000,00');
    expect(valor('Início e fim previstos')).toHaveTextContent('05/01/2026');
    expect(valor('Fim projetado')).toHaveTextContent('10/03/2027');
  });

  it('desvio em pontos positivo vem com sinal "+"', async () => {
    await abrir(comPrazo({ avancoPlanejado: 40, avancoReal: 42.5, desvioPontos: 2.5 }));

    expect(dica('Avanço planejado × real')).toContain('+2,5 p.p.');
  });
});

describe('KPIs - rótulo das fórmulas, avisos e truncado', () => {
  it('mostra o rótulo do backend e não a reserva local', async () => {
    await abrir(kpis());

    expect(screen.getByText(ROTULO_FORMULAS)).toBeInTheDocument();
    expect(screen.queryByText(/Fórmulas provisórias: SPI = avanço real/)).not.toBeInTheDocument();
  });

  it.each([[''], ['   ']])('rótulo %j do backend cai na reserva local', async (rotuloFormulas) => {
    server.use(...kpisApi(kpis({ rotuloFormulas })).handlers);
    renderApp(ROTA_KPIS, 'Admin');

    expect(await screen.findByText(/Fórmulas provisórias: SPI = avanço real/)).toBeInTheDocument();
  });

  it('sem fórmulas provisórias e sem rótulo, a faixa de fórmulas não aparece', async () => {
    server.use(...kpisApi(kpis({ formulasProvisorias: false, rotuloFormulas: null })).handlers);
    renderApp(ROTA_KPIS, 'Admin');

    await screen.findByText('Evolução do SPI e do CPI');
    expect(screen.queryByText(/Fórmulas provisórias/)).not.toBeInTheDocument();
  });

  it('vários avisos viram lista e todos aparecem', async () => {
    await abrir(kpis({ avisos: ['Aviso um do backend.', 'Aviso dois do backend.'] }));

    const itens = screen.getAllByRole('listitem').map((i) => i.textContent);
    expect(itens).toEqual(expect.arrayContaining(['Aviso um do backend.', 'Aviso dois do backend.']));
  });

  it('truncado COM aviso do backend mostra o do backend e não a mensagem local', async () => {
    await abrir(kpis({ truncado: true, avisos: ['Série limitada a 120 meses (backend).'] }));

    expect(screen.getByText('Série limitada a 120 meses (backend).')).toBeInTheDocument();
    expect(screen.queryByText(/série mensal foi limitada/i)).not.toBeInTheDocument();
  });

  it('truncado SEM aviso mostra a mensagem local; sem truncado e sem avisos não há faixa de atenção', async () => {
    await abrir(kpis({ truncado: true, avisos: [] }));
    expect(screen.getByText(/série mensal foi limitada/i)).toBeInTheDocument();
  });

  it('sem truncado e sem avisos nenhuma faixa de atenção aparece', async () => {
    await abrir(kpis({ truncado: false, avisos: [] }));

    expect(screen.queryByText(/série mensal foi limitada/i)).not.toBeInTheDocument();
    expect(within(document.body).queryByText(/Etapas sem data real/)).not.toBeInTheDocument();
  });
});
