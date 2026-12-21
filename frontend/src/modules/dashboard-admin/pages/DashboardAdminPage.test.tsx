import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  dashboardAdmin,
  dashboardAdminApi,
  dashboardAdminVazio,
  etapaAdmin,
  OBRA_ID,
  ROTA_DASHBOARD,
} from '@/test/dashboardAdmin';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

/** Troca o espaço não separável do Intl ("R$ 1,00") por espaço comum, para comparar texto. */
const norm = (texto: string | null | undefined) => (texto ?? '').replace(/\u00a0/g, ' ');

const abrir = async (resposta = dashboardAdmin(), role: 'Admin' | 'Master' = 'Admin') => {
  const api = dashboardAdminApi(resposta);
  server.use(...api.handlers);
  renderApp(ROTA_DASHBOARD, role);
  await screen.findByRole('heading', { level: 1, name: resposta.obra.nome });
  return api;
};

/** Bloco do KPI (o `<div>` que tem o rótulo, o valor e a dica). */
const kpi = (rotulo: string) => {
  const bloco = screen.getByText(rotulo, { selector: 'p' }).parentElement;
  if (!bloco) throw new Error(`KPI "${rotulo}" sem bloco`);
  return bloco;
};

describe('Dashboard admin - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)('%s entra, vê a obra e envia o Bearer', async (role) => {
    const api = await abrir(dashboardAdmin(), role);

    expect(screen.queryByRole('heading', { name: 'Sem permissão' })).not.toBeInTheDocument();
    expect(api.autorizacoes.length).toBeGreaterThan(0);
    expect(api.autorizacoes.every((a) => a.startsWith('Bearer '))).toBe(true);
  });

  it('Cliente é barrado em /admin/obras/:obraId e nenhuma chamada é feita', async () => {
    const api = dashboardAdminApi();
    server.use(...api.handlers);
    renderApp(ROTA_DASHBOARD, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByText('Custo real')).not.toBeInTheDocument();
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('deslogado vai ao login e nenhuma chamada é feita', async () => {
    const api = dashboardAdminApi();
    server.use(...api.handlers);
    renderApp(ROTA_DASHBOARD);

    expect(await screen.findByRole('button', { name: /entrar/i })).toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('a tela só chama o endpoint do dashboard admin da obra da rota', async () => {
    const chamadas: string[] = [];
    server.use(
      http.get(`${API}/obras/:obraId/dashboard-admin`, ({ request }) => {
        chamadas.push(new URL(request.url).pathname);
        return HttpResponse.json(dashboardAdmin());
      }),
    );
    renderApp(ROTA_DASHBOARD, 'Admin');
    await screen.findByRole('heading', { level: 1, name: 'Residencial Aurora' });

    expect(chamadas).toEqual([`/obras/${OBRA_ID}/dashboard-admin`]);
  });
});

describe('Dashboard admin - cliente da obra', () => {
  it('mostra "Cliente: nome" no cabeçalho quando a obra tem cliente', async () => {
    const base = dashboardAdmin();
    await abrir(dashboardAdmin({ obra: { ...base.obra, clienteNome: 'Maria Souza' } }));

    expect(screen.getByText(/^Cliente: Maria Souza · /)).toBeInTheDocument();
  });

  it('sem cliente, não mostra a linha "Cliente:"', async () => {
    await abrir();

    expect(screen.queryByText(/Cliente:/)).not.toBeInTheDocument();
  });
});

describe('Dashboard admin - KPIs e formatação pt-BR', () => {
  it('mostra título da obra, status e os oito KPIs formatados', async () => {
    await abrir();

    // o primeiro "Em andamento" é o da obra (no cabeçalho); o segundo é o da etapa "Estrutura"
    expect(screen.getAllByText('Em andamento')).toHaveLength(2);
    expect(norm(kpi('Valor contratado').textContent)).toContain('R$ 100.000,00');
    expect(norm(kpi('Valor medido').textContent)).toContain('R$ 50.000,00');
    expect(norm(kpi('Valor a medir').textContent)).toContain('R$ 50.000,00');
    expect(norm(kpi('Custo real').textContent)).toContain('R$ 30.000,00');
    expect(norm(kpi('Margem').textContent)).toContain('R$ 20.000,00');
    expect(kpi('Margem').textContent).toContain('40,0% do valor medido');
    expect(kpi('SPI (prazo)').textContent).toContain('1,40');
    expect(kpi('CPI (custo)').textContent).toContain('2,33');
    expect(kpi('Avanço real').textContent).toContain('70%');
    expect(kpi('Avanço real').textContent).toContain('Planejado: 50%');
  });

  it('margem negativa aparece em vermelho (token danger) e com sinal', async () => {
    const base = dashboardAdmin();
    await abrir(
      dashboardAdmin({
        valores: { ...base.valores, valorMedido: 20000, custoReal: 30000, margemReais: -10000, margemPercentual: -50 },
      }),
    );

    const bloco = kpi('Margem');
    const valor = bloco.querySelectorAll('p')[1];
    expect(norm(valor?.textContent)).toMatch(/-R\$ 10\.000,00/);
    expect(valor).toHaveClass('text-danger');
    expect(bloco.textContent).toContain('-50,0% do valor medido');
  });

  it('margem positiva não é vermelha', async () => {
    await abrir();

    expect(kpi('Margem').querySelectorAll('p')[1]).not.toHaveClass('text-danger');
  });

  it('medido acima do contratado: troca o rótulo, mostra o valor absoluto e some "Valor a medir"', async () => {
    const base = dashboardAdmin();
    await abrir(
      dashboardAdmin({
        valores: { ...base.valores, valorContratado: 100000, valorMedido: 120000, valorAMedir: -20000 },
      }),
    );

    const bloco = kpi('Medido acima do contratado');
    expect(norm(bloco.querySelectorAll('p')[1]?.textContent)).toBe('R$ 20.000,00');
    expect(bloco.querySelectorAll('p')[1]).toHaveClass('text-danger');
    expect(screen.queryByText('Valor a medir')).not.toBeInTheDocument();
  });

  it('SPI, CPI e margem nulos viram "n/d", nunca 0', async () => {
    await abrir(dashboardAdminVazio());

    expect(kpi('SPI (prazo)').textContent).toContain('n/d');
    expect(kpi('CPI (custo)').textContent).toContain('n/d');
    expect(kpi('Margem').textContent).toContain('n/d do valor medido');
    expect(kpi('SPI (prazo)').textContent).not.toMatch(/0,00/);
  });

  it('SPI abaixo de 0,9 é vermelho e a partir de 1 é verde', async () => {
    const base = dashboardAdmin();
    await abrir(dashboardAdmin({ indicadores: { ...base.indicadores, spi: 0.5, cpi: 1.2 } }));

    expect(kpi('SPI (prazo)').querySelectorAll('p')[1]).toHaveClass('text-danger');
    expect(kpi('CPI (custo)').querySelectorAll('p')[1]).toHaveClass('text-success');
  });
});

describe('Dashboard admin - avisos', () => {
  it('fórmulas provisórias: aviso informativo visível', async () => {
    await abrir();

    expect(screen.getByText(/fórmulas provisórias/i)).toBeInTheDocument();
  });

  it('exibe o texto `rotuloFormulas` enviado pelo backend (PLAN-09 e API.md: "a tela deve exibir")', async () => {
    await abrir(dashboardAdmin({ rotuloFormulas: 'Texto do backend: fórmulas ainda não validadas (v2).' }));

    expect(screen.getByText('Texto do backend: fórmulas ainda não validadas (v2).')).toBeInTheDocument();
  });

  it('sem fórmulas provisórias, o aviso não aparece', async () => {
    await abrir(dashboardAdmin({ formulasProvisorias: false, rotuloFormulas: null }));

    expect(screen.queryByText(/fórmulas provisórias/i)).not.toBeInTheDocument();
  });

  it('etapasSemDatas > 0 mostra o aviso com a contagem (singular e plural)', async () => {
    const base = dashboardAdmin();
    await abrir(dashboardAdmin({ indicadores: { ...base.indicadores, etapasSemDatas: 1 } }));

    expect(screen.getByText(/etapas sem datas previstas/i)).toBeInTheDocument();
    expect(screen.getByText(/\(1 etapa sem datas\)/)).toBeInTheDocument();
  });

  it('etapasSemDatas = 3 usa o plural e prefere o texto vindo do backend', async () => {
    const base = dashboardAdmin();
    await abrir(
      dashboardAdmin({
        indicadores: { ...base.indicadores, etapasSemDatas: 3 },
        avisos: ['3 etapas ficaram fora do avanço planejado.'],
      }),
    );

    expect(screen.getByText(/3 etapas ficaram fora do avanço planejado\./)).toBeInTheDocument();
    expect(screen.getByText(/\(3 etapas sem datas\)/)).toBeInTheDocument();
  });

  it('etapasSemDatas = 0: nenhum aviso de datas', async () => {
    await abrir();

    expect(screen.queryByText(/sem datas/i)).not.toBeInTheDocument();
  });
});

describe('Dashboard admin - prazo e categorias', () => {
  it('card de prazo mostra datas em dd/mm/aaaa e as linhas de dias', async () => {
    await abrir();

    expect(screen.getByText('10/01/2026')).toBeInTheDocument();
    expect(screen.getByText('31/12/2026')).toBeInTheDocument();
    expect(screen.getByText('72 dias')).toBeInTheDocument();
    expect(screen.getByText('Sem atraso')).toBeInTheDocument();
    expect(screen.getByText('Termina 49 dias depois da previsão')).toBeInTheDocument();
  });

  it('prazo estourado: "Passou há" e atraso em dias', async () => {
    const base = dashboardAdmin();
    await abrir(
      dashboardAdmin({
        prazo: { ...base.prazo, diasRestantes: -5, atrasoDias: 12, desvioProjetadoDias: -3 },
      }),
    );

    expect(screen.getByText('Passou há 5 dias')).toBeInTheDocument();
    expect(screen.getByText('12 dias')).toBeInTheDocument();
    expect(screen.getByText('Termina 3 dias antes da previsão')).toBeInTheDocument();
  });

  it('sem previsão: "Sem prazo definido" e "n/d" no desvio', async () => {
    await abrir(dashboardAdminVazio());

    expect(screen.getByText('Sem prazo definido')).toBeInTheDocument();
    expect(screen.getByText('n/d', { selector: 'dd' })).toBeInTheDocument();
  });

  it('custo por categoria: três linhas, rótulos em português, valores e fatias', async () => {
    await abrir();

    const lista = screen.getByRole('list', { name: 'Custo por categoria' });
    const itens = within(lista).getAllByRole('listitem');
    expect(itens).toHaveLength(3);
    expect(norm(itens[0]?.textContent)).toContain('Mão de obra');
    expect(norm(itens[0]?.textContent)).toContain('R$ 15.000,00 · 50%');
    expect(norm(itens[1]?.textContent)).toContain('Material');
    expect(norm(itens[1]?.textContent)).toContain('R$ 10.000,00 · 33%');
    expect(norm(itens[2]?.textContent)).toContain('Equipamento');
    expect(norm(itens[2]?.textContent)).toContain('R$ 5.000,00 · 17%');
  });

  it('categorias zeradas: estado vazio em vez da lista', async () => {
    await abrir(dashboardAdminVazio());

    expect(screen.getByText('Nenhum custo lançado ainda')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Custo por categoria' })).not.toBeInTheDocument();
  });
});

describe('Dashboard admin - série mensal', () => {
  it('começa em "Mensal", com legenda e gráfico descrito para leitor de tela', async () => {
    await abrir();

    expect(screen.getByRole('tab', { name: 'Mensal' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Acumulado' })).toHaveAttribute('aria-selected', 'false');
    const legenda = screen.getByRole('list', { name: 'Legenda do gráfico' });
    expect(within(legenda).getByText('Valor medido')).toBeInTheDocument();
    expect(within(legenda).getByText('Custo real')).toBeInTheDocument();
    const grafico = screen.getByRole('img', { name: /Gráfico de custo real e valor medido por mês/ });
    expect(norm(grafico.getAttribute('aria-label'))).toContain('de Jul/26 a Out/26');
    expect(norm(grafico.getAttribute('aria-label'))).toContain('custo real R$ 30.000,00');
    expect(norm(grafico.getAttribute('aria-label'))).toContain('valor medido R$ 50.000,00');
  });

  it('alternar para "Acumulado" e voltar a "Mensal" mantém o gráfico e a tabela alternativa', async () => {
    await abrir();
    const usuario = userEvent.setup();

    await usuario.click(screen.getByRole('tab', { name: 'Acumulado' }));
    expect(screen.getByRole('tab', { name: 'Acumulado' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('img', { name: /Gráfico de custo real/ })).toBeInTheDocument();

    await usuario.click(screen.getByRole('tab', { name: 'Mensal' }));
    expect(screen.getByRole('tab', { name: 'Mensal' })).toHaveAttribute('aria-selected', 'true');
  });

  it('tabela alternativa traz um mês por linha, mensal e acumulado, incluindo meses zerados', async () => {
    await abrir();

    const tabela = screen.getByRole('table', { name: 'Custo real e valor medido por mês' });
    const linhas = within(tabela).getAllByRole('row');
    expect(linhas).toHaveLength(1 + 4);
    const setembro = linhas.find((l) => /Setembro de 2026/.test(l.textContent ?? ''));
    expect(setembro).toBeDefined();
    const celulas = within(setembro as HTMLElement)
      .getAllByRole('cell')
      .map((c) => norm(c.textContent));
    expect(celulas).toEqual(['Setembro de 2026', 'R$ 0,00', 'R$ 0,00', 'R$ 25.000,00', 'R$ 30.000,00']);
  });

  it('série vazia: estado vazio, sem abas nem gráfico', async () => {
    await abrir(dashboardAdminVazio());

    expect(screen.getByText('Ainda não há lançamentos nem medições')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Mensal' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Gráfico/ })).not.toBeInTheDocument();
  });
});

describe('Dashboard admin - etapas', () => {
  it('uma linha por etapa, na ordem da API', async () => {
    await abrir();

    expect(screen.getByTitle('Fundação').closest('tr')).toBeInTheDocument();
    expect(screen.getByTitle('Estrutura').closest('tr')).toBeInTheDocument();
    const nomes = screen.getAllByTitle(/^(Fundação|Estrutura)$/).map((e) => e.textContent);
    expect(nomes).toEqual(['Fundação', 'Estrutura']);
  });

  it('linha da etapa em andamento mostra % concluído, % planejado e as duas faixas de datas', async () => {
    await abrir();

    const linha = screen.getByTitle('Estrutura').closest('tr') as HTMLElement;
    const c = within(linha)
      .getAllByRole('cell')
      .map((x) => norm(x.textContent));
    expect(c).toEqual(['Estrutura', '60%', '50%', '40%', '16/03/2026 – 30/12/2026', '21/03/2026 – —', 'Em andamento']);
  });

  it('etapa concluída mostra o badge "Concluída"', async () => {
    await abrir();

    const linha = screen.getByTitle('Fundação').closest('tr') as HTMLElement;
    expect(within(linha).getByText('Concluída')).toBeInTheDocument();
    expect(within(linha).queryByText('Atrasada')).not.toBeInTheDocument();
  });

  it('etapa atrasada mostra o badge "Atrasada" no lugar da situação', async () => {
    const base = dashboardAdmin();
    await abrir(
      dashboardAdmin({
        etapas: [
          ...base.etapas,
          etapaAdmin({
            etapaId: 'aa0e8400-e29b-41d4-a716-446655440002',
            nome: 'Acabamento',
            ordem: 3,
            status: 'em_andamento',
            percentualConcluido: 10,
            dataFimPrevista: '2026-09-01',
            dataFimReal: null,
            atrasada: true,
          }),
        ],
      }),
    );

    const linha = screen.getByTitle('Acabamento').closest('tr') as HTMLElement;
    expect(within(linha).getByText('Atrasada')).toBeInTheDocument();
    expect(within(linha).queryByText('Em andamento')).not.toBeInTheDocument();
    expect(screen.getAllByText('Atrasada')).toHaveLength(1);
  });

  it('etapa sem datas: percentual planejado e períodos viram "—"', async () => {
    await abrir(
      dashboardAdmin({
        etapas: [
          etapaAdmin({
            nome: 'Paisagismo',
            status: 'nao_iniciada',
            percentualConcluido: 0,
            percentualPlanejado: null,
            dataInicioPrevista: null,
            dataFimPrevista: null,
            dataInicioReal: null,
            dataFimReal: null,
          }),
        ],
      }),
    );

    const linha = screen.getByTitle('Paisagismo').closest('tr') as HTMLElement;
    const c = within(linha)
      .getAllByRole('cell')
      .map((x) => x.textContent);
    expect(c.slice(2)).toEqual(['0%', '—', '—', '—', 'Não iniciada']);
  });

  it('sem etapas: estado vazio', async () => {
    await abrir(dashboardAdminVazio());

    expect(screen.getByText('Nenhuma etapa cadastrada ainda')).toBeInTheDocument();
  });
});

describe('Dashboard admin - carregando, vazio e erro', () => {
  it('carregando: mostra o status "Carregando dashboard…" e nenhum KPI, depois o conteúdo', async () => {
    let liberar: () => void = () => {};
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras/:obraId/dashboard-admin`, async () => {
        await portao;
        return HttpResponse.json(dashboardAdmin());
      }),
    );
    renderApp(ROTA_DASHBOARD, 'Admin');

    expect(await screen.findByText('Carregando dashboard…')).toBeInTheDocument();
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();
    liberar();
    expect(await screen.findByText('SPI (prazo)')).toBeInTheDocument();
    expect(screen.queryByText('Carregando dashboard…')).not.toBeInTheDocument();
  });

  it('obra sem dados não é erro: zeros, "n/d" e estados vazios dos cards', async () => {
    await abrir(dashboardAdminVazio());

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(norm(kpi('Custo real').textContent)).toContain('R$ 0,00');
    expect(screen.getByText('Ainda não há lançamentos nem medições')).toBeInTheDocument();
    expect(screen.getByText('Nenhum custo lançado ainda')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma etapa cadastrada ainda')).toBeInTheDocument();
  });

  it('500 mostra a mensagem, o código do suporte e "Tentar novamente" que recarrega', async () => {
    let falhar = true;
    server.use(
      http.get(`${API}/obras/:obraId/dashboard-admin`, () =>
        falhar
          ? HttpResponse.json({ requestId: 'req-dash-500', message: 'Erro interno.' }, { status: 500 })
          : HttpResponse.json(dashboardAdmin()),
      ),
    );
    renderApp(ROTA_DASHBOARD, 'Admin');

    expect(await screen.findByText(/Código para o suporte: req-dash-500/)).toBeInTheDocument();
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();

    falhar = false;
    await userEvent.setup().click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(await screen.findByText('SPI (prazo)')).toBeInTheDocument();
  });

  it('403 do backend mostra erro tratado, sem dados', async () => {
    server.use(http.get(`${API}/obras/:obraId/dashboard-admin`, () => new HttpResponse(null, { status: 403 })));
    renderApp(ROTA_DASHBOARD, 'Admin');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/permissão/i));
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();
  });

  it('404 (obra inexistente) mostra erro, sem dados', async () => {
    server.use(http.get(`${API}/obras/:obraId/dashboard-admin`, () => new HttpResponse(null, { status: 404 })));
    renderApp(ROTA_DASHBOARD, 'Admin');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('SPI (prazo)')).not.toBeInTheDocument();
  });
});
