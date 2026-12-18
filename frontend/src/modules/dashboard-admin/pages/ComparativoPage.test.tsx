import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { comparativo, comparativoApi, comparativoObra, OBRA_ID, ROTA_COMPARATIVO } from '@/test/dashboardAdmin';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const norm = (texto: string | null | undefined) => (texto ?? '').replace(/\u00a0/g, ' ');

const abrir = async (api = comparativoApi(), role: 'Admin' | 'Master' = 'Admin') => {
  server.use(...api.handlers);
  renderApp(ROTA_COMPARATIVO, role);
  await screen.findByRole('table');
  return api;
};

const linhaDe = (nome: string) => screen.getByTitle(nome).closest('tr') as HTMLElement;
const celulas = (linha: HTMLElement) => within(linha).getAllByRole('cell');

describe('Comparativo - acesso por perfil', () => {
  it.each(['Admin', 'Master'] as const)('%s entra, vê o título e envia o Bearer', async (role) => {
    const api = await abrir(comparativoApi(), role);

    expect(screen.getByRole('heading', { level: 1, name: 'Comparativo entre obras' })).toBeInTheDocument();
    expect(api.autorizacoes.length).toBeGreaterThan(0);
    expect(api.autorizacoes.every((a) => a.startsWith('Bearer '))).toBe(true);
  });

  it('Cliente é barrado, não vê custo real nem margem e nenhuma chamada é feita', async () => {
    const api = comparativoApi();
    server.use(...api.handlers);
    renderApp(ROTA_COMPARATIVO, 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Custo real')).not.toBeInTheDocument();
    expect(screen.queryByText('Margem')).not.toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('deslogado vai ao login e nenhuma chamada é feita', async () => {
    const api = comparativoApi();
    server.use(...api.handlers);
    renderApp(ROTA_COMPARATIVO);

    expect(await screen.findByRole('button', { name: /entrar/i })).toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('a primeira chamada vai sem query string', async () => {
    const api = await abrir();

    expect(api.consultas[0]).toBe('');
  });
});

describe('Comparativo - linhas', () => {
  it('uma linha por obra, na ordem da API, com cabeçalhos das colunas', async () => {
    await abrir();

    const tabela = screen.getByRole('table');
    const cabecalhos = within(tabela)
      .getAllByRole('columnheader')
      .map((c) => c.textContent);
    expect(cabecalhos).toEqual([
      'Obra',
      'Status',
      'Contratado',
      'Medido',
      'Custo real',
      'Margem',
      'SPI',
      'CPI',
      'Avanço real / plan.',
      'Dashboard',
    ]);
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(2);
    expect(linhas[0]?.textContent).toContain('Residencial Aurora');
    expect(linhas[1]?.textContent).toContain('Sobrado Bela Vista');
  });

  it('formata valores em reais, margem com uma casa, índices com duas e avanço em %', async () => {
    await abrir();

    const c = celulas(linhaDe('Residencial Aurora')).map((x) => norm(x.textContent));
    expect(c.slice(0, 9)).toEqual([
      'Residencial Aurora',
      'Em andamento',
      'R$ 100.000,00',
      'R$ 50.000,00',
      'R$ 30.000,00',
      '40,0%',
      '1,40',
      '2,33',
      '70% / 50%',
    ]);
  });

  it('valores nulos viram "n/d" (margem, SPI, CPI), nunca 0', async () => {
    await abrir();

    const c = celulas(linhaDe('Sobrado Bela Vista')).map((x) => norm(x.textContent));
    expect(c[1]).toBe('Pausada');
    expect(c.slice(5, 8)).toEqual(['n/d', 'n/d', 'n/d']);
    expect(c[8]).toBe('0% / 0%');
  });

  it('SPI e CPI abaixo de 0,9 são vermelhos e a partir de 1 são verdes', async () => {
    await abrir(
      comparativoApi(
        comparativo({
          items: [
            comparativoObra({ nome: 'Obra Boa', spi: 1.1, cpi: 1 }),
            comparativoObra({ obraId: '770e8400-e29b-41d4-a716-446655440009', nome: 'Obra Ruim', spi: 0.5, cpi: 0.3 }),
          ],
        }),
      ),
    );

    const boa = celulas(linhaDe('Obra Boa'));
    const ruim = celulas(linhaDe('Obra Ruim'));
    expect(boa[6]).toHaveClass('text-success');
    expect(boa[7]).toHaveClass('text-success');
    expect(ruim[6]).toHaveClass('text-danger');
    expect(ruim[7]).toHaveClass('text-danger');
  });

  it('margem negativa (prejuízo) sai em vermelho e margem positiva não', async () => {
    await abrir(
      comparativoApi(
        comparativo({
          items: [
            comparativoObra({ nome: 'Obra Lucro', margemPercentual: 12.5 }),
            comparativoObra({
              obraId: '770e8400-e29b-41d4-a716-446655440008',
              nome: 'Obra Prejuizo',
              margemPercentual: -11,
            }),
          ],
        }),
      ),
    );

    const lucro = celulas(linhaDe('Obra Lucro'))[5];
    const prejuizo = celulas(linhaDe('Obra Prejuizo'))[5];
    expect(prejuizo).toHaveClass('text-danger');
    expect(lucro).not.toHaveClass('text-danger');
  });

  it('badge de status em português para os três status da API (PascalCase)', async () => {
    await abrir(
      comparativoApi(
        comparativo({
          items: [
            comparativoObra({ nome: 'A', status: 'EmAndamento' }),
            comparativoObra({ obraId: 'x2', nome: 'B', status: 'Concluida' }),
            comparativoObra({ obraId: 'x3', nome: 'C', status: 'Pausada' }),
          ],
        }),
      ),
    );

    expect(celulas(linhaDe('A'))[1]).toHaveTextContent('Em andamento');
    expect(celulas(linhaDe('B'))[1]).toHaveTextContent('Concluída');
    expect(celulas(linhaDe('C'))[1]).toHaveTextContent('Pausada');
  });

  it('aviso de fórmulas provisórias aparece quando o backend pede', async () => {
    await abrir();
    expect(screen.getByText(/fórmulas provisórias/i)).toBeInTheDocument();
  });

  it('exibe o texto `rotuloFormulas` enviado pelo backend (PLAN-09 e API.md: "a tela deve exibir")', async () => {
    await abrir(
      comparativoApi(comparativo({ rotuloFormulas: 'Texto do backend: fórmulas ainda não validadas (v2).' })),
    );

    expect(screen.getByText('Texto do backend: fórmulas ainda não validadas (v2).')).toBeInTheDocument();
  });

  it('sem fórmulas provisórias, o aviso não aparece', async () => {
    await abrir(comparativoApi(comparativo({ formulasProvisorias: false, rotuloFormulas: null })));

    expect(screen.queryByText(/fórmulas provisórias/i)).not.toBeInTheDocument();
  });

  it('cada linha tem link para o dashboard da própria obra', async () => {
    await abrir();

    const link = within(linhaDe('Residencial Aurora')).getByRole('link', {
      name: 'Abrir dashboard de Residencial Aurora',
    });
    expect(link).toHaveAttribute('href', `/admin/obras/${OBRA_ID}`);
    const outro = within(linhaDe('Sobrado Bela Vista')).getByRole('link', {
      name: 'Abrir dashboard de Sobrado Bela Vista',
    });
    expect(outro).toHaveAttribute('href', '/admin/obras/770e8400-e29b-41d4-a716-446655440001');
  });
});

describe('Comparativo - truncado', () => {
  it('truncado = true mostra o aviso com o limite', async () => {
    await abrir(comparativoApi(comparativo({ truncado: true, limite: 200 })));

    expect(screen.getByText(/Mostrando só as primeiras 200 obras, por nome/)).toBeInTheDocument();
  });

  it('truncado = false não mostra o aviso', async () => {
    await abrir();

    expect(screen.queryByText(/Mostrando só as primeiras/)).not.toBeInTheDocument();
  });
});

describe('Comparativo - filtros', () => {
  it('status vai ao backend em snake_case e as opções cobrem os três status', async () => {
    const api = await abrir();
    const select = screen.getByLabelText('Status') as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['todos', 'em_andamento', 'concluida', 'pausada']);

    await userEvent.setup().selectOptions(select, 'em_andamento');

    await waitFor(() => expect(api.consultas).toContain('?status=em_andamento'));
    expect(api.consultas.some((q) => /status=EmAndamento/.test(q))).toBe(false);
  });

  it('voltar a "Todos os status" remove o parâmetro da query', async () => {
    const api = await abrir();
    const usuario = userEvent.setup();
    const select = screen.getByLabelText('Status');

    await usuario.selectOptions(select, 'pausada');
    await waitFor(() => expect(api.consultas).toContain('?status=pausada'));
    await usuario.selectOptions(select, 'todos');

    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
  });

  it('busca com atraso: digitar rápido gera UMA chamada com o texto final (aparado)', async () => {
    const api = await abrir();
    const antes = api.chamadas;
    const campo = screen.getByLabelText('Buscar');

    fireEvent.change(campo, { target: { value: 'a' } });
    fireEvent.change(campo, { target: { value: 'au' } });
    fireEvent.change(campo, { target: { value: '  aurora  ' } });

    expect(api.chamadas).toBe(antes);
    await waitFor(() => expect(api.chamadas).toBe(antes + 1));
    expect(api.consultas[api.consultas.length - 1]).toBe('?busca=aurora');
    expect(api.consultas.filter((q) => /busca=(a|au)(&|$)/.test(q))).toEqual([]);
  });

  it('busca e status juntos vão na mesma chamada', async () => {
    const api = await abrir();

    await userEvent.setup().selectOptions(screen.getByLabelText('Status'), 'concluida');
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'casa' } });

    await waitFor(() => expect(api.consultas).toContain('?status=concluida&busca=casa'));
  });

  it('busca só com espaços não gera filtro: a primeira chamada nova já traz o texto útil', async () => {
    const api = await abrir();
    const antes = api.consultas.length;

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'x' } });

    await waitFor(() => expect(api.consultas.length).toBeGreaterThan(antes));
    expect(api.consultas.slice(antes)).toEqual(['?busca=x']);
  });

  it('a tabela mostra o resultado do filtro vindo do servidor', async () => {
    server.use(
      http.get(`${API}/dashboard/comparativo`, ({ request }) => {
        const status = new URL(request.url).searchParams.get('status');
        const todas = comparativo();
        return HttpResponse.json(
          status === 'pausada' ? { ...todas, items: todas.items.filter((i) => i.status === 'Pausada') } : todas,
        );
      }),
    );
    renderApp(ROTA_COMPARATIVO, 'Admin');
    await screen.findByTitle('Residencial Aurora');

    await userEvent.setup().selectOptions(screen.getByLabelText('Status'), 'pausada');

    await waitFor(() => expect(screen.queryByTitle('Residencial Aurora')).not.toBeInTheDocument());
    expect(screen.getByTitle('Sobrado Bela Vista')).toBeInTheDocument();
  });

  it('sem resultado com filtro: mensagem própria e "Limpar filtros" restaura busca, status e a lista', async () => {
    server.use(
      http.get(`${API}/dashboard/comparativo`, ({ request }) => {
        const filtrando = new URL(request.url).search !== '';
        return HttpResponse.json(filtrando ? comparativo({ items: [] }) : comparativo());
      }),
    );
    renderApp(ROTA_COMPARATIVO, 'Admin');
    await screen.findByTitle('Residencial Aurora');
    const usuario = userEvent.setup();

    await usuario.selectOptions(screen.getByLabelText('Status'), 'concluida');
    expect(await screen.findByText('Nenhuma obra com esses filtros')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(await screen.findByTitle('Residencial Aurora')).toBeInTheDocument();
    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('todos');
    expect((screen.getByLabelText('Buscar') as HTMLInputElement).value).toBe('');
    expect(screen.queryByText('Nenhuma obra com esses filtros')).not.toBeInTheDocument();
  });

  it('o campo de busca limita o texto a 150 caracteres (limite do backend)', async () => {
    await abrir();

    expect(screen.getByLabelText('Buscar')).toHaveAttribute('maxlength', '150');
  });
});

describe('Comparativo - carregando, vazio e erro', () => {
  it('carregando: status "Carregando comparativo…", sem tabela; depois a tabela', async () => {
    let liberar: () => void = () => {};
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/dashboard/comparativo`, async () => {
        await portao;
        return HttpResponse.json(comparativo());
      }),
    );
    renderApp(ROTA_COMPARATIVO, 'Admin');

    expect(await screen.findByText('Carregando comparativo…')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    liberar();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.queryByText('Carregando comparativo…')).not.toBeInTheDocument();
  });

  it('sem obras e sem filtro: estado vazio, sem botão de limpar', async () => {
    server.use(...comparativoApi(comparativo({ items: [] })).handlers);
    renderApp(ROTA_COMPARATIVO, 'Admin');

    expect(await screen.findByText('Nenhuma obra cadastrada')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
  });

  it('500 mostra o código do suporte e "Tentar novamente" recarrega', async () => {
    let falhar = true;
    server.use(
      http.get(`${API}/dashboard/comparativo`, () =>
        falhar
          ? HttpResponse.json({ requestId: 'req-comp-500', message: 'Erro interno.' }, { status: 500 })
          : HttpResponse.json(comparativo()),
      ),
    );
    renderApp(ROTA_COMPARATIVO, 'Admin');

    expect(await screen.findByText(/Código para o suporte: req-comp-500/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    falhar = false;
    await userEvent.setup().click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('400 do backend (filtro inválido) mostra erro tratado, sem tabela', async () => {
    server.use(
      http.get(`${API}/dashboard/comparativo`, () =>
        HttpResponse.json(
          { title: 'One or more validation errors occurred.', status: 400, errors: { status: ['inválido'] } },
          { status: 400 },
        ),
      ),
    );
    renderApp(ROTA_COMPARATIVO, 'Admin');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('403 do backend mostra erro tratado, sem dados', async () => {
    server.use(http.get(`${API}/dashboard/comparativo`, () => new HttpResponse(null, { status: 403 })));
    renderApp(ROTA_COMPARATIVO, 'Admin');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/permissão/i));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
