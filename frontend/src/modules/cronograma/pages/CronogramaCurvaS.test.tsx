import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { EtapaCronograma } from '@/interfaces/etapa';
import {
  curvaS,
  curvaSApi,
  OBRA_ID_CURVA,
  pontosCurva,
  ROTA_CRONOGRAMA_ADMIN,
  ROTA_CRONOGRAMA_CLIENTE,
  ROTULO_FORMULAS,
} from '@/test/curvaS';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const etapas = (): EtapaCronograma[] => [
  {
    id: 'e1',
    obraId: OBRA_ID_CURVA,
    nome: 'Fundação',
    ordem: 1,
    percentualPeso: 10,
    dataInicioPrevista: '2026-02-01',
    dataFimPrevista: '2026-11-01',
    dataInicioReal: null,
    dataFimReal: null,
    status: 'em_andamento',
    percentualConcluido: 40,
    createdAt: '2026-01-10T12:00:00Z',
  },
];

const etapasHandler = () => http.get(`${API}/obras/${OBRA_ID_CURVA}/etapas`, () => HttpResponse.json(etapas()));

/** Registra etapas + Curva S com a resposta dada. */
function api(resposta = curvaS()) {
  const curva = curvaSApi(resposta);
  server.use(...curva.handlers, etapasHandler());
  return curva;
}

const kpi = (rotulo: string) => screen.getByText(rotulo).closest('div') as HTMLElement;
const valorDoKpi = (rotulo: string) => within(kpi(rotulo)).getByText(/%|p\.p\.|n\/d/);

describe('Curva S: KPIs e formatação', () => {
  it('mostra planejado, real e desvio de hoje em % e pontos percentuais', async () => {
    api(curvaS({ avancoPlanejado: 33.3, avancoReal: 41.2, desvioPontos: 7.9 }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await screen.findByText('Planejado hoje');
    expect(valorDoKpi('Planejado hoje')).toHaveTextContent('33,3%');
    expect(valorDoKpi('Real hoje (estimado)')).toHaveTextContent('41,2%');
    expect(valorDoKpi('Desvio')).toHaveTextContent('+7,9 p.p.');
    expect(screen.getByText('Real menos planejado')).toBeInTheDocument();
  });

  it('desvio negativo usa a cor de perigo e mantém o sinal', async () => {
    api(curvaS({ avancoPlanejado: 76.6, avancoReal: 47, desvioPontos: -29.6 }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await screen.findByText('Planejado hoje');
    const desvio = valorDoKpi('Desvio');
    expect(desvio).toHaveTextContent('-29,6 p.p.');
    expect(desvio).toHaveClass('text-danger');
    expect(desvio).not.toHaveClass('text-success');
  });

  it.each([
    [0, '0,0 p.p.'],
    [20, '+20,0 p.p.'],
  ])('desvio %s (zero ou positivo) usa a cor de sucesso', async (desvio, texto) => {
    api(curvaS({ desvioPontos: desvio }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await screen.findByText('Planejado hoje');
    const el = valorDoKpi('Desvio');
    expect(el).toHaveTextContent(texto);
    expect(el).toHaveClass('text-success');
    expect(el).not.toHaveClass('text-danger');
  });

  it('valores nulos viram "n/d" (nunca 0) e o desvio sem base não é nem verde nem vermelho', async () => {
    api(curvaS({ avancoPlanejado: null, avancoReal: null, desvioPontos: null }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await screen.findByText('Planejado hoje');
    expect(valorDoKpi('Planejado hoje')).toHaveTextContent('n/d');
    expect(valorDoKpi('Real hoje (estimado)')).toHaveTextContent('n/d');
    const desvio = valorDoKpi('Desvio');
    expect(desvio).toHaveTextContent('n/d');
    expect(desvio).not.toHaveClass('text-danger');
    expect(desvio).not.toHaveClass('text-success');
  });
});

describe('Curva S: avisos', () => {
  it('usa o rotuloFormulas do backend', async () => {
    api(curvaS({ rotuloFormulas: 'Texto do backend sobre as fórmulas.' }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText('Texto do backend sobre as fórmulas.')).toBeInTheDocument();
    expect(screen.queryByText(/o sistema não guarda o histórico de avanço/)).not.toBeInTheDocument();
  });

  it.each([null, '', '   '])('rotuloFormulas %j cai no texto local de reserva', async (rotulo) => {
    api(curvaS({ rotuloFormulas: rotulo }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText(/o sistema não guarda o histórico de avanço/)).toBeInTheDocument();
  });

  it('formulasProvisorias false: sem a faixa de fórmulas', async () => {
    api(curvaS({ formulasProvisorias: false, rotuloFormulas: null }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await screen.findByText('Planejado hoje');
    expect(screen.queryByText(/fórmulas provisórias/i)).not.toBeInTheDocument();
    expect(screen.queryByText(ROTULO_FORMULAS)).not.toBeInTheDocument();
  });

  it('mostra todos os avisos do backend e a contagem de etapas sem datas (plural)', async () => {
    api(curvaS({ avisos: ['Primeiro aviso.', 'Segundo aviso.'], etapasSemDatas: 3 }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText(/Primeiro aviso\. Segundo aviso\..*3 etapas sem datas/)).toBeInTheDocument();
  });

  it('etapasSemDatas > 0 sem avisos do backend: texto local com a contagem no singular', async () => {
    api(curvaS({ avisos: [], etapasSemDatas: 1 }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText(/Há etapas sem datas.*\(1 etapa sem datas\)/)).toBeInTheDocument();
  });

  it('etapasSemDatas 0 e sem avisos: nenhuma faixa de atenção', async () => {
    api(curvaS({ avisos: [], etapasSemDatas: 0, truncado: false }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await screen.findByText('Planejado hoje');
    expect(screen.queryByText(/sem datas/)).not.toBeInTheDocument();
    expect(screen.queryByText(/cortada/)).not.toBeInTheDocument();
  });

  it('truncado avisa que a curva foi cortada no limite', async () => {
    api(curvaS({ truncado: true }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText(/A curva foi cortada no limite de 120 pontos/)).toBeInTheDocument();
  });
});

describe('Curva S: gráfico, legenda e tabela', () => {
  it('legenda com Planejado, Real estimado e Hoje (hoje dentro da série); gráfico com resumo acessível', async () => {
    api();
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    const legenda = await screen.findByRole('list', { name: 'Legenda do gráfico' });
    const itens = within(legenda)
      .getAllByRole('listitem')
      .map((li) => li.textContent?.trim());
    expect(itens).toEqual(['Planejado', 'Real estimado', 'Hoje']);

    const grafico = screen.getByRole('img', { name: /^Curva S, de Fev\/26 a Nov\/26/ });
    expect(grafico).toHaveAccessibleName(/Hoje: planejado 50,0%, real estimado 70,0%/);
  });

  it('hoje fora da série: a legenda não promete a linha "Hoje"', async () => {
    api(curvaS({ hoje: '2027-05-15' }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    const legenda = await screen.findByRole('list', { name: 'Legenda do gráfico' });
    expect(
      within(legenda)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.trim()),
    ).toEqual(['Planejado', 'Real estimado']);
  });

  it('aba Tabela: uma linha por ponto, "n/d" onde planejado ou real é nulo e "(hoje)" marcado', async () => {
    const pontos = [
      ...pontosCurva().slice(0, 4),
      { data: '2026-11-01', planejado: null, real: null },
      { data: '2026-12-01', planejado: 100, real: null },
    ];
    api(curvaS({ pontos }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    await userEvent.click(await screen.findByRole('tab', { name: 'Tabela' }));
    const tabela = await screen.findByRole('table', { name: 'Avanço planejado e real estimado por data' });
    const linhas = within(tabela).getAllByRole('row').slice(1);
    expect(linhas).toHaveLength(pontos.length);

    expect(linhas[1]).toHaveTextContent('Mar/26');
    expect(linhas[1]).toHaveTextContent('26,7%');
    expect(linhas[1]).toHaveTextContent('23,1%');
    expect(linhas[3]).toHaveTextContent('20/10/2026');
    expect(linhas[3]).toHaveTextContent('(hoje)');
    expect(linhas[3]).toHaveTextContent('70,0%');
    // planejado e real nulos: nunca 0
    expect(linhas[4]).toHaveTextContent('Nov/26');
    expect(within(linhas[4] as HTMLElement).getAllByText('n/d')).toHaveLength(2);
    // real nulo depois de hoje
    expect(linhas[5]).toHaveTextContent('100,0%');
    expect(within(linhas[5] as HTMLElement).getAllByText('n/d')).toHaveLength(1);
    expect(within(tabela).getAllByText('(hoje)')).toHaveLength(1);
  });

  it('pontos vazios (obra sem etapas): vazio tracejado, KPIs n/d, sem abas e sem legenda', async () => {
    api(curvaS({ avancoPlanejado: null, avancoReal: null, desvioPontos: null, pontos: [], rotuloFormulas: null }));
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText('Sem etapas com datas para montar a curva')).toBeInTheDocument();
    expect(screen.getAllByText('n/d')).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: 'Gráfico' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Legenda do gráfico' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /^Curva S/ })).not.toBeInTheDocument();
  });
});

describe('Curva S: carregando e erros', () => {
  it('carregando: skeleton do card enquanto a curva não chega, e a linha do tempo já aparece', async () => {
    let liberar = () => {};
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras/${OBRA_ID_CURVA}/curva-s`, async () => {
        await portao;
        return HttpResponse.json(curvaS());
      }),
      etapasHandler(),
    );
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText('Carregando Curva S…')).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Linha do tempo das etapas' })).toBeInTheDocument();
    expect(screen.queryByText('Planejado hoje')).not.toBeInTheDocument();

    liberar();
    expect(await screen.findByText('Planejado hoje')).toBeInTheDocument();
    expect(screen.queryByText('Carregando Curva S…')).not.toBeInTheDocument();
  });

  it('500: código do suporte, "Tentar novamente" refaz a chamada e mostra a curva', async () => {
    let chamadas = 0;
    server.use(
      http.get(`${API}/obras/${OBRA_ID_CURVA}/curva-s`, () => {
        chamadas += 1;
        if (chamadas === 1) {
          return HttpResponse.json({ requestId: 'req-curva-9', message: 'Erro interno' }, { status: 500 });
        }
        return HttpResponse.json(curvaS());
      }),
      etapasHandler(),
    );
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText(/Código para o suporte: req-curva-9/)).toBeInTheDocument();
    expect(screen.queryByText('Planejado hoje')).not.toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Linha do tempo das etapas' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Planejado hoje')).toBeInTheDocument();
    expect(chamadas).toBe(2);
    expect(screen.queryByText(/req-curva-9/)).not.toBeInTheDocument();
  });

  it.each([
    [403, 'Você não tem permissão para esta ação.'],
    [404, 'Não encontrado.'],
  ])('%s na Curva S: mensagem no card, sem KPIs, linha do tempo preservada', async (status, mensagem) => {
    server.use(
      http.get(`${API}/obras/${OBRA_ID_CURVA}/curva-s`, () => new HttpResponse(null, { status })),
      etapasHandler(),
    );
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText(mensagem)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(screen.queryByText('Planejado hoje')).not.toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Linha do tempo das etapas' })).toBeInTheDocument();
  });
});

describe('Curva S: acesso', () => {
  it('deslogado vai para o login sem chamar /curva-s nem /etapas', async () => {
    const curva = curvaSApi();
    let etapasChamadas = 0;
    server.use(
      ...curva.handlers,
      http.get(`${API}/obras/${OBRA_ID_CURVA}/etapas`, () => {
        etapasChamadas += 1;
        return HttpResponse.json(etapas());
      }),
    );
    renderApp(ROTA_CRONOGRAMA_ADMIN);

    await waitFor(() => expect(screen.queryByText('Planejado hoje')).not.toBeInTheDocument());
    expect(screen.queryByText('Curva S')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Cronograma' })).not.toBeInTheDocument();
    expect(curva.chamadas).toBe(0);
    expect(etapasChamadas).toBe(0);
  });

  it('Admin e Master mandam o token do usuário na chamada da Curva S', async () => {
    const curva = api();
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Master');

    await screen.findByText('Planejado hoje');
    expect(curva.autorizacoes.length).toBeGreaterThan(0);
    expect(curva.autorizacoes.every((a) => a === 'Bearer token-falso-de-teste')).toBe(true);
  });

  it('cliente: cronograma normal (KPIs de etapas, linha do tempo), sem card, abas, legenda nem chamada à curva', async () => {
    const curva = api();
    renderApp(ROTA_CRONOGRAMA_CLIENTE, 'Client');

    expect(await screen.findByRole('region', { name: 'Linha do tempo das etapas' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Cronograma' })).toBeInTheDocument();
    expect(screen.getByText('As etapas da sua obra e os prazos previstos.')).toBeInTheDocument();
    expect(screen.queryByText(/curva s/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Legenda do gráfico' })).not.toBeInTheDocument();
    expect(screen.queryByText(/p\.p\./)).not.toBeInTheDocument();
    expect(screen.queryByText(/fórmulas provisórias/i)).not.toBeInTheDocument();
    expect(curva.chamadas).toBe(0);
  });

  it('cliente com cronograma vazio continua vendo a mensagem do cliente, sem chamar /curva-s', async () => {
    const curva = curvaSApi();
    server.use(
      ...curva.handlers,
      http.get(`${API}/obras/${OBRA_ID_CURVA}/etapas`, () => HttpResponse.json([])),
    );
    renderApp(ROTA_CRONOGRAMA_CLIENTE, 'Client');

    expect(await screen.findByText('O cronograma desta obra ainda não foi cadastrado')).toBeInTheDocument();
    expect(screen.getByText('Quando a Khaz Engenharia cadastrar as etapas, elas aparecem aqui.')).toBeInTheDocument();
    expect(curva.chamadas).toBe(0);
  });

  it('cliente: erro 500 do cronograma continua com o código do suporte, sem chamar /curva-s', async () => {
    const curva = curvaSApi();
    server.use(
      ...curva.handlers,
      http.get(`${API}/obras/${OBRA_ID_CURVA}/etapas`, () =>
        HttpResponse.json({ requestId: 'req-cli-1', message: 'Erro interno' }, { status: 500 }),
      ),
    );
    renderApp(ROTA_CRONOGRAMA_CLIENTE, 'Client');

    expect(await screen.findByText(/req-cli-1/)).toBeInTheDocument();
    expect(curva.chamadas).toBe(0);
  });

  it('admin com cronograma vazio: mensagem do admin e nenhuma chamada à Curva S', async () => {
    const curva = curvaSApi();
    server.use(
      ...curva.handlers,
      http.get(`${API}/obras/${OBRA_ID_CURVA}/etapas`, () => HttpResponse.json([])),
    );
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(await screen.findByText('O cronograma desta obra ainda não foi cadastrado')).toBeInTheDocument();
    expect(screen.getByText('Cadastre as etapas no Gantt editável para montar o cronograma.')).toBeInTheDocument();
    expect(curva.chamadas).toBe(0);
  });
});
