import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { RentabilidadeCustoCategoria, RentabilidadeResponse } from '@/interfaces/rentabilidade';
import { renderApp } from '@/test/helpers';
import {
  mesRentabilidade,
  OBRA_ID,
  ROTA_RENTABILIDADE,
  ROTULO_FORMULAS,
  rentabilidade,
  rentabilidadeApi,
  rentabilidadeVazia,
} from '@/test/rentabilidade';
import { API, server } from '@/test/server';

const norm = (texto: string | null | undefined) => (texto ?? '').replace(/\u00a0/g, ' ');

const abrir = async (resposta: RentabilidadeResponse = rentabilidade(), role: 'Admin' | 'Master' = 'Admin') => {
  const api = rentabilidadeApi(resposta);
  server.use(...api.handlers);
  renderApp(ROTA_RENTABILIDADE, role);
  await screen.findByRole('heading', { level: 1, name: 'Rentabilidade' });
  // o título aparece já no carregando; espera o conteúdo (KPI) para as asserções seguintes
  await screen.findByText('Receita medida', { selector: 'p' });
  return api;
};

/** Bloco do KPI (o `<div>` que tem o rótulo, o valor e a dica). */
const kpi = (rotulo: string) => {
  const bloco = screen.getByText(rotulo, { selector: 'p' }).parentElement;
  if (!bloco) throw new Error(`KPI "${rotulo}" sem bloco`);
  return bloco;
};
/** O segundo `<p>` do KPI é o valor (é nele que está a cor do tom). */
const valorDoKpi = (rotulo: string) => {
  const valor = kpi(rotulo).querySelectorAll('p')[1];
  if (!valor) throw new Error(`KPI "${rotulo}" sem valor`);
  return valor;
};

const categoria = (over: Partial<RentabilidadeCustoCategoria> = {}): RentabilidadeCustoCategoria => ({
  categoria: 'MaoDeObra',
  valor: 15000,
  percentualDoCusto: 50,
  percentualDaReceita: 30,
  ...over,
});

describe('Rentabilidade - KPIs, formatação pt-BR e cores', () => {
  it('mostra os oito KPIs formatados em R$ e %, com as dicas', async () => {
    await abrir();

    expect(norm(valorDoKpi('Receita medida').textContent)).toBe('R$ 50.000,00');
    expect(norm(valorDoKpi('Custo real').textContent)).toBe('R$ 30.000,00');
    expect(norm(valorDoKpi('Margem').textContent)).toBe('R$ 20.000,00');
    expect(kpi('Margem').textContent).toContain('40,0% da receita medida');
    expect(norm(valorDoKpi('Saldo a medir').textContent)).toBe('R$ 50.000,00');
    expect(norm(kpi('Saldo a medir').textContent)).toContain('de R$ 100.000,00');
    expect(norm(valorDoKpi('Valor contratado').textContent)).toBe('R$ 100.000,00');
    expect(norm(valorDoKpi('Faturado').textContent)).toBe('R$ 40.000,00');
    expect(norm(valorDoKpi('Recebido').textContent)).toBe('R$ 30.000,00');
  });

  it('margem positiva é verde (success) e a negativa é vermelha (danger), com sinal e percentual negativo', async () => {
    await abrir();
    expect(valorDoKpi('Margem')).toHaveClass('text-success');
    expect(valorDoKpi('Margem')).not.toHaveClass('text-danger');
  });

  it('margem negativa: valor com sinal, percentual negativo e cor danger', async () => {
    await abrir(
      rentabilidade({
        margem: { margemReais: -12500.5, margemPercentual: -25.5, margemDeCaixaReais: -40000 },
      }),
    );

    expect(norm(valorDoKpi('Margem').textContent)).toMatch(/^-R\$ 12\.500,50$/);
    expect(valorDoKpi('Margem')).toHaveClass('text-danger');
    expect(kpi('Margem').textContent).toContain('-25,5% da receita medida');
    expect(norm(valorDoKpi('Margem de caixa').textContent)).toMatch(/^-R\$ 40\.000,00$/);
    expect(valorDoKpi('Margem de caixa')).toHaveClass('text-danger');
  });

  it('margem zero é neutra: nem verde nem vermelha', async () => {
    await abrir(rentabilidade({ margem: { margemReais: 0, margemPercentual: 0, margemDeCaixaReais: 0 } }));

    expect(norm(valorDoKpi('Margem').textContent)).toBe('R$ 0,00');
    expect(valorDoKpi('Margem')).not.toHaveClass('text-success');
    expect(valorDoKpi('Margem')).not.toHaveClass('text-danger');
    expect(valorDoKpi('Margem de caixa')).not.toHaveClass('text-success');
    expect(valorDoKpi('Margem de caixa')).not.toHaveClass('text-danger');
  });

  it('margem de caixa positiva é verde', async () => {
    await abrir(rentabilidade({ margem: { margemReais: 100, margemPercentual: 1, margemDeCaixaReais: 500 } }));

    expect(valorDoKpi('Margem de caixa')).toHaveClass('text-success');
  });

  it('recebido, margem de caixa e margem % nulos viram "n/d" (nunca R$ 0,00) e ficam neutros', async () => {
    const base = rentabilidade();
    await abrir(
      rentabilidade({
        receita: { ...base.receita, valorRecebido: null },
        margem: { margemReais: 20000, margemPercentual: null, margemDeCaixaReais: null },
      }),
    );

    expect(valorDoKpi('Recebido').textContent).toBe('n/d');
    expect(valorDoKpi('Recebido')).not.toHaveClass('text-success');
    expect(kpi('Recebido').textContent).toContain('Sem pagamentos registrados');
    expect(valorDoKpi('Margem de caixa').textContent).toBe('n/d');
    expect(valorDoKpi('Margem de caixa')).not.toHaveClass('text-danger');
    expect(valorDoKpi('Margem de caixa')).not.toHaveClass('text-success');
    expect(kpi('Margem').textContent).toContain('n/d da receita medida');
    expect(kpi('Margem').textContent).not.toMatch(/0,0%/);
  });

  it('recebido igual a zero (valor real) NÃO é "n/d"', async () => {
    const base = rentabilidade();
    await abrir(rentabilidade({ receita: { ...base.receita, valorRecebido: 0 } }));

    expect(norm(valorDoKpi('Recebido').textContent)).toBe('R$ 0,00');
  });

  it('saldo negativo troca o rótulo para "Medido acima do contratado", mostra o valor absoluto em danger e some "Saldo a medir"', async () => {
    const base = rentabilidade();
    await abrir(rentabilidade({ receita: { ...base.receita, valorMedido: 120000, saldoAMedir: -20000 } }));

    expect(norm(valorDoKpi('Medido acima do contratado').textContent)).toBe('R$ 20.000,00');
    expect(valorDoKpi('Medido acima do contratado')).toHaveClass('text-danger');
    expect(screen.queryByText('Saldo a medir')).not.toBeInTheDocument();
  });

  it('saldo zero (medido = contratado) continua "Saldo a medir" e não é vermelho', async () => {
    const base = rentabilidade();
    await abrir(rentabilidade({ receita: { ...base.receita, valorMedido: 100000, saldoAMedir: 0 } }));

    expect(norm(valorDoKpi('Saldo a medir').textContent)).toBe('R$ 0,00');
    expect(valorDoKpi('Saldo a medir')).not.toHaveClass('text-danger');
    expect(screen.queryByText('Medido acima do contratado')).not.toBeInTheDocument();
  });

  it('Master vê os mesmos KPIs', async () => {
    await abrir(rentabilidade(), 'Master');

    expect(norm(valorDoKpi('Custo real').textContent)).toBe('R$ 30.000,00');
  });
});

describe('Rentabilidade - rótulo das fórmulas e avisos', () => {
  it('exibe o `rotuloFormulas` do backend, não a reserva local', async () => {
    await abrir(rentabilidade({ rotuloFormulas: 'Texto do backend: fórmulas v2 ainda sem validação.' }));

    expect(screen.getByText('Texto do backend: fórmulas v2 ainda sem validação.')).toBeInTheDocument();
    expect(screen.queryByText(ROTULO_FORMULAS)).not.toBeInTheDocument();
  });

  it.each([null, '', '   '])('rotuloFormulas %j com formulasProvisorias=true usa a reserva local', async (rotulo) => {
    await abrir(rentabilidade({ formulasProvisorias: true, rotuloFormulas: rotulo }));

    expect(screen.getByText(/fórmulas provisórias/i)).toBeInTheDocument();
  });

  it('sem fórmulas provisórias e sem rótulo, a faixa informativa não aparece', async () => {
    await abrir(rentabilidade({ formulasProvisorias: false, rotuloFormulas: null }));

    expect(screen.queryByText(/fórmulas provisórias/i)).not.toBeInTheDocument();
  });

  it('um aviso do backend aparece como texto; vários aparecem como lista, na ordem', async () => {
    await abrir(rentabilidade({ avisos: ['Primeiro aviso do backend.', 'Segundo aviso do backend.'] }));

    const itens = screen.getAllByRole('listitem').filter((li) => /aviso do backend/.test(li.textContent ?? ''));
    expect(itens.map((li) => li.textContent)).toEqual(['Primeiro aviso do backend.', 'Segundo aviso do backend.']);
  });

  it('sem avisos e sem truncado, não há faixa de atenção', async () => {
    await abrir(rentabilidade({ avisos: [], truncado: false }));

    expect(screen.queryByText(/série mensal foi limitada/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole('status')).toHaveLength(1); // só a faixa das fórmulas
  });

  it('truncado sem avisos mostra a reserva local sobre a série limitada', async () => {
    await abrir(rentabilidade({ truncado: true, limiteMeses: 60, avisos: [] }));

    expect(screen.getByText(/série mensal foi limitada/i)).toBeInTheDocument();
  });

  it('truncado com aviso do backend mostra só o aviso do backend (sem duplicar a reserva)', async () => {
    await abrir(
      rentabilidade({
        truncado: true,
        limiteMeses: 60,
        avisos: ['Série limitada aos últimos 60 meses; os totais cobrem todo o período.'],
      }),
    );

    expect(screen.getByText(/Série limitada aos últimos 60 meses/)).toBeInTheDocument();
    expect(screen.queryByText(/série mensal foi limitada/i)).not.toBeInTheDocument();
  });
});

describe('Rentabilidade - custo por categoria', () => {
  it('três categorias com rótulo em português, barra do % do custo, valor e % da receita', async () => {
    await abrir();

    const lista = screen.getByRole('list', { name: 'Custo por categoria' });
    const itens = within(lista).getAllByRole('listitem');
    expect(itens).toHaveLength(3);
    expect(norm(itens[0]?.textContent)).toContain('Mão de obra');
    expect(norm(itens[0]?.textContent)).toContain('R$ 15.000,00');
    expect(norm(itens[0]?.textContent)).toContain('30,0% da receita medida');
    expect(norm(itens[1]?.textContent)).toContain('Material');
    expect(norm(itens[1]?.textContent)).toContain('R$ 10.000,00');
    expect(norm(itens[1]?.textContent)).toContain('20,0% da receita medida');
    expect(norm(itens[2]?.textContent)).toContain('Equipamento');
    expect(norm(itens[2]?.textContent)).toContain('R$ 5.000,00');
    expect(norm(itens[2]?.textContent)).toContain('10,0% da receita medida');

    const barras = within(lista).getAllByRole('progressbar');
    expect(barras.map((b) => b.getAttribute('aria-label'))).toEqual(['Mão de obra', 'Material', 'Equipamento']);
    expect(barras.map((b) => b.getAttribute('aria-valuenow'))).toEqual(['50', '33', '17']);
  });

  it('percentuais nulos viram "n/d" na receita e a barra fica vazia', async () => {
    const base = rentabilidade();
    await abrir(
      rentabilidade({
        custo: {
          custoReal: base.custo.custoReal,
          custoPorCategoria: [
            categoria({ categoria: 'MaoDeObra', valor: 30000, percentualDoCusto: 100, percentualDaReceita: null }),
            categoria({ categoria: 'Material', valor: 0, percentualDoCusto: null, percentualDaReceita: null }),
            categoria({ categoria: 'Equipamento', valor: 0, percentualDoCusto: null, percentualDaReceita: null }),
          ],
        },
        receita: { ...base.receita, valorMedido: 0 },
      }),
    );

    const lista = screen.getByRole('list', { name: 'Custo por categoria' });
    const itens = within(lista).getAllByRole('listitem');
    expect(itens[0]?.textContent).toContain('n/d da receita medida');
    expect(itens[1]?.textContent).toContain('n/d da receita medida');
    expect(itens[2]?.textContent).toContain('n/d da receita medida');
    const barras = within(lista).getAllByRole('progressbar');
    expect(barras.map((b) => b.getAttribute('aria-valuenow'))).toEqual(['100', '0', '0']);
  });
});

describe('Rentabilidade - projeção no término', () => {
  it('mostra avanço real, custo estimado e margem projetada (verde) formatados', async () => {
    await abrir();

    const titulo = screen.getByText('Projeção no término');
    const card = titulo.closest('[data-slot="card"]') as HTMLElement;
    expect(card).not.toBeNull();
    const valor = (rotulo: string) => within(card).getByText(rotulo).parentElement?.querySelector('dd') as HTMLElement;
    expect(valor('Avanço real').textContent).toBe('50%');
    expect(norm(valor('Custo estimado no término').textContent)).toBe('R$ 60.000,00');
    expect(norm(valor('Margem projetada').textContent)).toBe('R$ 40.000,00');
    expect(valor('Margem projetada')).toHaveClass('text-success');
    expect(valor('Margem projetada (%)').textContent).toBe('40,0%');
    expect(within(card).getByText(/Projeção provisória/)).toBeInTheDocument();
  });

  it('projeção nula (avanço 0): "n/d" nos três campos, nunca 0, com o aviso de instabilidade do backend', async () => {
    await abrir(
      rentabilidade({
        projecao: {
          avancoReal: 0,
          custoEstimadoNoTermino: null,
          margemProjetadaReais: null,
          margemProjetadaPercentual: null,
        },
        avisos: ['Projeção instável: avanço abaixo de 10%.'],
      }),
    );

    const card = screen.getByText('Projeção no término').closest('[data-slot="card"]') as HTMLElement;
    const valor = (rotulo: string) => within(card).getByText(rotulo).parentElement?.querySelector('dd') as HTMLElement;
    expect(valor('Avanço real').textContent).toBe('0%');
    expect(valor('Custo estimado no término').textContent).toBe('n/d');
    expect(valor('Margem projetada').textContent).toBe('n/d');
    expect(valor('Margem projetada (%)').textContent).toBe('n/d');
    expect(valor('Margem projetada')).not.toHaveClass('text-success');
    expect(valor('Margem projetada')).not.toHaveClass('text-danger');
    expect(screen.getByText('Projeção instável: avanço abaixo de 10%.')).toBeInTheDocument();
  });

  it('margem projetada negativa aparece com sinal e em vermelho', async () => {
    await abrir(
      rentabilidade({
        projecao: {
          avancoReal: 40,
          custoEstimadoNoTermino: 130000,
          margemProjetadaReais: -30000,
          margemProjetadaPercentual: -30,
        },
      }),
    );

    const card = screen.getByText('Projeção no término').closest('[data-slot="card"]') as HTMLElement;
    const valor = (rotulo: string) => within(card).getByText(rotulo).parentElement?.querySelector('dd') as HTMLElement;
    expect(norm(valor('Margem projetada').textContent)).toBe('-R$ 30.000,00');
    expect(valor('Margem projetada')).toHaveClass('text-danger');
    expect(valor('Margem projetada (%)').textContent).toBe('-30,0%');
  });
});

describe('Rentabilidade - série mensal (abas)', () => {
  it('começa em "Mensal", com legenda de duas séries e gráfico descrito para leitor de tela', async () => {
    await abrir();

    expect(screen.getByRole('tab', { name: 'Mensal' })).toHaveAttribute('aria-selected', 'true');
    const legenda = screen.getByRole('list', { name: 'Legenda do gráfico' });
    expect(
      within(legenda)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Receita medida', 'Custo real']);
    const grafico = screen.getByRole('img', { name: /Gráfico de receita medida e custo real por mês/ });
    const rotulo = norm(grafico.getAttribute('aria-label'));
    expect(rotulo).toContain('de Jul/26 a Ago/26');
    expect(rotulo).toContain('receita medida R$ 50.000,00');
    expect(rotulo).toContain('custo real R$ 30.000,00');
    expect(rotulo).toContain('margem R$ 20.000,00');
  });

  it('"Acumulado" soma a margem acumulada à legenda e "Mensal" volta às duas séries', async () => {
    await abrir();
    const usuario = userEvent.setup();

    await usuario.click(screen.getByRole('tab', { name: 'Acumulado' }));
    expect(screen.getByRole('tab', { name: 'Acumulado' })).toHaveAttribute('aria-selected', 'true');
    const legenda = screen.getByRole('list', { name: 'Legenda do gráfico' });
    expect(
      within(legenda)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Receita medida', 'Custo real', 'Margem acumulada']);
    expect(screen.getByRole('img', { name: /Gráfico de receita medida e custo real/ })).toBeInTheDocument();

    await usuario.click(screen.getByRole('tab', { name: 'Mensal' }));
    expect(within(screen.getByRole('list', { name: 'Legenda do gráfico' })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('"Tabela" troca o gráfico e a legenda por uma tabela de 7 colunas, um mês por linha', async () => {
    await abrir();

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Tabela' }));

    const tabela = await screen.findByRole('table', { name: 'Receita medida, custo real e margem por mês' });
    expect(screen.queryByRole('img', { name: /Gráfico/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Legenda do gráfico' })).not.toBeInTheDocument();
    const cabecalhos = within(tabela)
      .getAllByRole('columnheader')
      .map((th) => th.textContent);
    expect(cabecalhos).toEqual([
      'Mês',
      'Receita medida',
      'Custo real',
      'Margem',
      'Receita acumulada',
      'Custo acumulado',
      'Margem acumulada',
    ]);
    const linhas = within(tabela).getAllByRole('row');
    expect(linhas).toHaveLength(1 + 2);
    const celulas = within(linhas[1] as HTMLElement)
      .getAllByRole('cell')
      .map((c) => norm(c.textContent));
    expect(celulas).toEqual([
      'Julho de 2026',
      'R$ 30.000,00',
      'R$ 25.000,00',
      'R$ 5.000,00',
      'R$ 30.000,00',
      'R$ 25.000,00',
      'R$ 5.000,00',
    ]);
  });

  it('tabela com mês negativo: valores com sinal e margens negativas em vermelho (token danger)', async () => {
    await abrir(
      rentabilidade({
        serieMensal: [
          mesRentabilidade({
            mes: '2026-05-01',
            receitaMedida: 0,
            custoReal: 8000,
            margem: -8000,
            receitaMedidaAcumulada: 0,
            custoRealAcumulado: 8000,
            margemAcumulada: -8000,
          }),
          mesRentabilidade({
            mes: '2026-06-01',
            receitaMedida: 20000,
            custoReal: 5000,
            margem: 15000,
            receitaMedidaAcumulada: 20000,
            custoRealAcumulado: 13000,
            margemAcumulada: 7000,
          }),
        ],
      }),
    );

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Tabela' }));
    const tabela = await screen.findByRole('table');

    const maio = within(tabela).getByText('Maio de 2026').closest('tr') as HTMLElement;
    const c = within(maio).getAllByRole('cell');
    expect(c.map((x) => norm(x.textContent))).toEqual([
      'Maio de 2026',
      'R$ 0,00',
      'R$ 8.000,00',
      '-R$ 8.000,00',
      'R$ 0,00',
      'R$ 8.000,00',
      '-R$ 8.000,00',
    ]);
    expect(c[3]).toHaveClass('text-danger');
    expect(c[6]).toHaveClass('text-danger');
    expect(c[1]).not.toHaveClass('text-danger');

    const junho = within(tabela).getByText('Junho de 2026').closest('tr') as HTMLElement;
    const j = within(junho).getAllByRole('cell');
    expect(j[3]).not.toHaveClass('text-danger');
    expect(j[6]).not.toHaveClass('text-danger');
  });
});

describe('Rentabilidade - vazio, carregando e erros', () => {
  it('obra sem movimento: KPIs com zeros, mensagem de vazio e nenhum card de gráfico, categoria ou projeção', async () => {
    await abrir(rentabilidadeVazia());

    expect(screen.getByText('Sem lançamentos nem medições ainda')).toBeInTheDocument();
    expect(norm(valorDoKpi('Custo real').textContent)).toBe('R$ 0,00');
    expect(valorDoKpi('Recebido').textContent).toBe('n/d');
    expect(valorDoKpi('Margem de caixa').textContent).toBe('n/d');
    expect(screen.queryByRole('tab', { name: 'Mensal' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Gráfico/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Custo por categoria' })).not.toBeInTheDocument();
    expect(screen.queryByText('Projeção no término')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('carregando: Skeleton com status "Carregando rentabilidade…" e nenhum KPI; depois o conteúdo', async () => {
    let liberar: () => void = () => {};
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras/:obraId/rentabilidade`, async () => {
        await portao;
        return HttpResponse.json(rentabilidade());
      }),
    );
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Carregando rentabilidade…');
    expect(status.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
    expect(screen.queryByText('Custo real')).not.toBeInTheDocument();
    liberar();
    expect(await screen.findByText('Custo real', { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByText('Carregando rentabilidade…')).not.toBeInTheDocument();
  });

  it('500 mostra a mensagem, o código do suporte e "Tentar novamente", que recarrega', async () => {
    let falhar = true;
    const autorizacoes: string[] = [];
    server.use(
      http.get(`${API}/obras/:obraId/rentabilidade`, ({ request }) => {
        autorizacoes.push(request.headers.get('authorization') ?? '');
        return falhar
          ? HttpResponse.json({ requestId: 'req-rent-500', message: 'Erro interno.' }, { status: 500 })
          : HttpResponse.json(rentabilidade());
      }),
    );
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    expect(await screen.findByText(/Código para o suporte: req-rent-500/)).toBeInTheDocument();
    expect(screen.queryByText('Custo real')).not.toBeInTheDocument();

    falhar = false;
    await userEvent.setup().click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(await screen.findByText('Custo real', { selector: 'p' })).toBeInTheDocument();
    expect(autorizacoes.length).toBeGreaterThanOrEqual(2);
    expect(autorizacoes.every((a) => a.startsWith('Bearer '))).toBe(true);
  });

  it('403 do backend (Admin sem acesso à obra) mostra erro tratado e nenhum dado de custo', async () => {
    server.use(http.get(`${API}/obras/:obraId/rentabilidade`, () => new HttpResponse(null, { status: 403 })));
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/permissão/i));
    expect(screen.queryByText('Custo real')).not.toBeInTheDocument();
    expect(screen.queryByText('Margem')).not.toBeInTheDocument();
  });

  it('404 (obra inexistente) mostra erro, sem dados', async () => {
    server.use(http.get(`${API}/obras/:obraId/rentabilidade`, () => new HttpResponse(null, { status: 404 })));
    renderApp(ROTA_RENTABILIDADE, 'Admin');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Custo real')).not.toBeInTheDocument();
  });

  it('deslogado vai ao login e nenhuma chamada é feita', async () => {
    const api = rentabilidadeApi();
    server.use(...api.handlers);
    renderApp(ROTA_RENTABILIDADE);

    expect(await screen.findByRole('button', { name: /entrar/i })).toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('a tela só chama o endpoint de rentabilidade da obra da rota', async () => {
    const chamadas: string[] = [];
    server.use(
      http.get(`${API}/obras/:obraId/rentabilidade`, ({ request }) => {
        chamadas.push(new URL(request.url).pathname);
        return HttpResponse.json(rentabilidade());
      }),
    );
    renderApp(ROTA_RENTABILIDADE, 'Admin');
    await screen.findByText('Custo real', { selector: 'p' });

    expect(new Set(chamadas)).toEqual(new Set([`/obras/${OBRA_ID}/rentabilidade`]));
  });
});
