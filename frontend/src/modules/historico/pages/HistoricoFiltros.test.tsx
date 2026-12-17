import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { OpcoesAuditoria } from '@/interfaces/auditoria';
import { auditoriaApi, erro400, erro500, gerar, registro, ROTA } from '@/test/auditoria';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

const abrir = (api: ReturnType<typeof auditoriaApi>) => {
  server.use(...api.handlers);
  return renderApp(ROTA, 'Master');
};

const buscar = () => screen.getByLabelText('Buscar');
const de = () => screen.getByLabelText('De');
const ate = () => screen.getByLabelText('Até');
const selectAcao = () => screen.getByLabelText('Ação') as HTMLSelectElement;
const selectEntidade = () => screen.getByLabelText('Entidade') as HTMLSelectElement;
const opcoesDe = (select: HTMLSelectElement) =>
  Array.from(select.options).map((o) => ({ texto: o.textContent, valor: o.value }));

/** Espera as opções chegarem (o select só tem "Todas" até lá). */
const esperarOpcoes = () => waitFor(() => expect(selectAcao().options.length).toBeGreaterThan(1));

const dados = [
  registro({
    id: 'c0000000-0000-0000-0000-000000000011',
    acao: 'obra_criada',
    entidade: 'obra',
    createdAt: '2026-12-16T10:00:00Z',
  }),
  registro({
    id: 'c0000000-0000-0000-0000-000000000012',
    acao: 'contrato_criado',
    entidade: 'contrato',
    createdAt: '2026-12-10T10:00:00Z',
  }),
  registro({
    id: 'c0000000-0000-0000-0000-000000000013',
    acao: 'usuario_criado',
    entidade: 'user',
    usuarioNome: 'João Pereira',
    usuarioEmail: 'joao@example.com',
    createdAt: '2026-11-01T10:00:00Z',
  }),
];

describe('Histórico - busca', () => {
  it('debounce de 300 ms: digitar rápido gera UMA chamada com o texto final e nenhuma antes do prazo', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');
    const antes = api.consultas.length;

    const t0 = performance.now();
    fireEvent.change(buscar(), { target: { value: 'o' } });
    fireEvent.change(buscar(), { target: { value: 'ob' } });
    fireEvent.change(buscar(), { target: { value: 'obra' } });

    await waitFor(() => expect(api.consultas.length).toBe(antes + 1));
    expect(api.ultima().get('busca')).toBe('obra');
    expect(api.momentos[api.momentos.length - 1]! - t0).toBeGreaterThanOrEqual(280);
    expect(api.consultas.filter((c) => /busca=(o|ob)(&|$)/.test(c))).toEqual([]);
  });

  it('o texto é aparado: "  obra  " vira busca=obra', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');

    fireEvent.change(buscar(), { target: { value: '   obra  ' } });
    await waitFor(() => expect(api.ultima().get('busca')).toBe('obra'));
  });

  it('só espaços equivale a filtro ausente: nenhum parâmetro `busca` vai na query', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');

    const antes = api.consultas.length;

    fireEvent.change(buscar(), { target: { value: '     ' } });
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
    // um filtro de verdade depois: se os espaços tivessem gerado uma chamada, haveria duas
    fireEvent.change(buscar(), { target: { value: '     x' } });
    await waitFor(() => expect(api.ultima().get('busca')).toBe('x'));
    expect(api.consultas.length).toBe(antes + 1);
    expect(api.consultas.filter((c) => c.includes('busca=%20') || c.includes('busca=+'))).toEqual([]);
  });

  it('apagar a busca remove o parâmetro (nunca `?busca=` vazio)', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');

    fireEvent.change(buscar(), { target: { value: 'obra' } });
    await waitFor(() => expect(api.ultima().get('busca')).toBe('obra'));
    fireEvent.change(buscar(), { target: { value: '' } });
    await waitFor(() => expect(api.ultima().has('busca')).toBe(false));
    expect(api.consultas.every((c) => !/=(&|$)/.test(c))).toBe(true);
  });

  it('% e _ vão como texto (codificados), sem curinga', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');

    fireEvent.change(buscar(), { target: { value: '50%_x' } });
    await waitFor(() => expect(api.consultas.some((c) => c.includes('busca=50%25_x'))).toBe(true));
    expect(await screen.findByText('Nenhum registro com esses filtros')).toBeInTheDocument();
  });

  it('o campo aceita no máximo 150 caracteres e filtra por nome do autor, ação e e-mail', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');
    expect(buscar()).toHaveAttribute('maxlength', '150');

    fireEvent.change(buscar(), { target: { value: 'joão' } });
    await waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(1));
    expect(screen.getByText('João Pereira')).toBeInTheDocument();
  });
});

describe('Histórico - selects de ação e entidade', () => {
  it('antes das opções chegarem só há "Todas"; depois, rótulo em português e valor = código', async () => {
    const api = auditoriaApi(dados);
    const liberar = api.segurar();
    abrir(api);
    expect(opcoesDe(await waitFor(() => selectAcao()))).toEqual([{ texto: 'Todas as ações', valor: '' }]);
    expect(opcoesDe(selectEntidade())).toEqual([{ texto: 'Todas as entidades', valor: '' }]);
    liberar();

    await esperarOpcoes();
    expect(opcoesDe(selectAcao())).toContainEqual({ texto: 'Obra criada', valor: 'obra_criada' });
    expect(opcoesDe(selectAcao())).toContainEqual({ texto: 'Contrato criado', valor: 'contrato_criado' });
    expect(opcoesDe(selectEntidade())).toContainEqual({ texto: 'Obra', valor: 'obra' });
    expect(opcoesDe(selectEntidade())).toContainEqual({ texto: 'Usuário', valor: 'user' });
  });

  it('ordem alfabética do rótulo (e não do código); código desconhecido entra cru', async () => {
    const opcoes: OpcoesAuditoria = {
      acoes: ['equipe_criada', 'estoque_item_criado', 'etapa_criada', 'zz_novo'],
      entidades: ['estoque_item', 'equipe_membro', 'obra'],
    };
    abrir(auditoriaApi(dados, opcoes));
    await screen.findByRole('table');
    await esperarOpcoes();

    expect(opcoesDe(selectAcao()).map((o) => o.texto)).toEqual([
      'Todas as ações',
      'Etapa criada',
      'Item de estoque criado',
      'Membro da equipe criado',
      'zz_novo',
    ]);
    expect(opcoesDe(selectAcao()).map((o) => o.valor)).toEqual([
      '',
      'etapa_criada',
      'estoque_item_criado',
      'equipe_criada',
      'zz_novo',
    ]);
    expect(opcoesDe(selectEntidade()).map((o) => o.texto)).toEqual([
      'Todas as entidades',
      'Equipe',
      'Item de estoque',
      'Obra',
    ]);
  });

  it('escolher uma ação manda o CÓDIGO em `acao`; "Todas" tira o parâmetro', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');
    await esperarOpcoes();

    await userEvent.selectOptions(selectAcao(), 'obra_criada');
    await waitFor(() => expect(api.ultima().get('acao')).toBe('obra_criada'));
    await waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(1));

    await userEvent.selectOptions(selectAcao(), '');
    await waitFor(() => expect(api.ultima().has('acao')).toBe(false));
    await waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(3));
  });

  it('escolher uma entidade manda o código em `entidade`; combina com a ação (E)', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');
    await esperarOpcoes();

    await userEvent.selectOptions(selectEntidade(), 'contrato');
    await waitFor(() => expect(api.ultima().get('entidade')).toBe('contrato'));
    await userEvent.selectOptions(selectAcao(), 'obra_criada');
    await waitFor(() => expect(api.ultima().get('acao')).toBe('obra_criada'));
    expect(api.ultima().get('entidade')).toBe('contrato');
    expect(await screen.findByText('Nenhum registro com esses filtros')).toBeInTheDocument();
  });

  it('falha em /auditoria/opcoes não bloqueia: selects só com "Todas", aviso e a tabela aparece', async () => {
    const api = auditoriaApi(dados);
    api.forcarOpcoes = () => erro500('req-opcoes-1');
    abrir(api);

    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(await screen.findByText(/Não foi possível carregar as opções de ação e entidade/)).toBeInTheDocument();
    expect(opcoesDe(selectAcao())).toEqual([{ texto: 'Todas as ações', valor: '' }]);
    expect(opcoesDe(selectEntidade())).toEqual([{ texto: 'Todas as entidades', valor: '' }]);
    // busca e período continuam funcionando
    fireEvent.change(buscar(), { target: { value: 'obra' } });
    await waitFor(() => expect(api.ultima().get('busca')).toBe('obra'));
  });
});

describe('Histórico - período (UTC)', () => {
  it('mostra a dica de que o período usa o dia em UTC', async () => {
    abrir(auditoriaApi(dados));
    await screen.findByRole('table');
    expect(screen.getByText(/O período usa o dia em UTC/)).toBeVisible();
  });

  it('De e Até vão como yyyy-MM-dd; mesmo dia é válido', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');

    fireEvent.change(de(), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(api.ultima().get('de')).toBe('2026-12-10'));
    fireEvent.change(ate(), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(api.ultima().get('ate')).toBe('2026-12-10'));
    await waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(1));
    expect(api.ultima().get('de')).toBe('2026-12-10');
  });

  it('Até anterior a De: erro no campo e NENHUMA requisição nova', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');
    fireEvent.change(de(), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(api.ultima().get('de')).toBe('2026-12-10'));
    const antes = api.consultas.length;

    fireEvent.change(ate(), { target: { value: '2026-12-09' } });

    expect(await screen.findByText('A data final não pode ser anterior à inicial.')).toBeInTheDocument();
    expect(ate()).toHaveAttribute('aria-invalid', 'true');
    expect(ate()).toHaveAccessibleDescription('A data final não pode ser anterior à inicial.');
    expect(screen.getByText('Corrija o período para ver os registros.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(api.consultas.length).toBe(antes);
    expect(api.consultas.some((c) => c.includes('ate=2026-12-09'))).toBe(false);

    // corrigir volta a consultar, e só a data corrigida chega à API
    fireEvent.change(ate(), { target: { value: '2026-12-12' } });
    await waitFor(() => expect(api.ultima().get('ate')).toBe('2026-12-12'));
    expect(api.consultas.length).toBe(antes + 1);
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it.each([
    ['De', '1999-12-31'],
    ['De', '2101-01-01'],
    ['Até', '1999-12-31'],
    ['Até', '2101-01-01'],
  ] as const)('%s com %s (fora de 2000-2100): erro no campo e nenhuma requisição', async (campo, valor) => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');
    const antes = api.consultas.length;

    fireEvent.change(screen.getByLabelText(campo), { target: { value: valor } });

    expect(await screen.findByText('Informe uma data entre 2000 e 2100.')).toBeInTheDocument();
    expect(screen.getByLabelText(campo)).toHaveAttribute('aria-invalid', 'true');
    expect(api.consultas.length).toBe(antes);

    // valor válido depois: só ele chega à API (o inválido nunca foi enviado)
    fireEvent.change(screen.getByLabelText(campo), { target: { value: '2026-06-01' } });
    await waitFor(() => expect(api.consultas.length).toBe(antes + 1));
    expect(api.consultas.some((c) => c.includes(valor))).toBe(false);
  });

  it('os limites 2000-01-01 e 2100-12-31 são aceitos e consultam', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');

    fireEvent.change(de(), { target: { value: '2000-01-01' } });
    fireEvent.change(ate(), { target: { value: '2100-12-31' } });
    await waitFor(() => expect(api.ultima().get('ate')).toBe('2100-12-31'));
    expect(api.ultima().get('de')).toBe('2000-01-01');
    expect(screen.queryByText('Informe uma data entre 2000 e 2100.')).not.toBeInTheDocument();
  });
});

describe('Histórico - 400 do servidor', () => {
  it('erro de busca, de e ate aparece junto de cada campo; sem alerta geral', async () => {
    const api = auditoriaApi(dados);
    api.forcarLista = () =>
      erro400({
        busca: ['A busca deve ter no máximo 150 caracteres.'],
        de: ['A data inicial é inválida.'],
        ate: ['A data final é inválida.'],
      });
    abrir(api);

    expect(await screen.findByText('A busca deve ter no máximo 150 caracteres.')).toBeInTheDocument();
    expect(buscar()).toHaveAccessibleDescription('A busca deve ter no máximo 150 caracteres.');
    expect(de()).toHaveAccessibleDescription('A data inicial é inválida.');
    expect(ate()).toHaveAccessibleDescription('A data final é inválida.');
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Dados inválidos.')).not.toBeInTheDocument();
  });

  it('`paginacao` vai para o alerta geral', async () => {
    const api = auditoriaApi(dados);
    api.forcarLista = () => erro400({ paginacao: ['pageIndex deve ser >= 0 e pageSize entre 1 e 100.'] });
    abrir(api);

    expect(await screen.findByText('pageIndex deve ser >= 0 e pageSize entre 1 e 100.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });

  it('campo e geral juntos: cada um no seu lugar', async () => {
    const api = auditoriaApi(dados);
    api.forcarLista = () => erro400({ busca: ['Busca inválida.'], acao: ['Ação inválida.'] });
    abrir(api);

    expect(await screen.findByText('Ação inválida.')).toBeInTheDocument();
    expect(buscar()).toHaveAccessibleDescription('Busca inválida.');
  });

  it('chave "constructor" no 400 não quebra a tela (vai para o alerta geral)', async () => {
    const api = auditoriaApi(dados);
    api.forcarLista = () =>
      new Response(JSON.stringify({ status: 400, errors: JSON.parse('{"constructor":["Erro estranho."]}') }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    abrir(api);

    expect(await screen.findByText('Erro estranho.')).toBeInTheDocument();
  });
});

describe('Histórico - Limpar filtros', () => {
  it('só aparece com filtro; zera busca, ação, entidade, De e Até e a consulta volta ao padrão', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');
    await esperarOpcoes();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();

    fireEvent.change(buscar(), { target: { value: 'obra' } });
    await userEvent.selectOptions(selectAcao(), 'obra_criada');
    await userEvent.selectOptions(selectEntidade(), 'obra');
    fireEvent.change(de(), { target: { value: '2026-01-01' } });
    fireEvent.change(ate(), { target: { value: '2026-12-31' } });
    await waitFor(() => expect(api.ultima().get('ate')).toBe('2026-12-31'));
    await waitFor(() => expect(api.ultima().get('busca')).toBe('obra'));

    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(buscar()).toHaveValue('');
    expect(selectAcao()).toHaveValue('');
    expect(selectEntidade()).toHaveValue('');
    expect(de()).toHaveValue('');
    expect(ate()).toHaveValue('');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?pageIndex=0&pageSize=20'));
    expect(await screen.findByText('3 registros')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
  });

  it('limpa também um período inválido e volta a consultar', async () => {
    const api = auditoriaApi(dados);
    abrir(api);
    await screen.findByRole('table');

    fireEvent.change(de(), { target: { value: '2026-12-10' } });
    fireEvent.change(ate(), { target: { value: '2026-12-01' } });
    await screen.findByText('A data final não pode ser anterior à inicial.');
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.queryByText('A data final não pode ser anterior à inicial.')).not.toBeInTheDocument();
  });
});

describe('Histórico - filtros e dados', () => {
  it('as opções são lidas uma vez e não dependem da página', async () => {
    const api = auditoriaApi(gerar(30));
    abrir(api);
    await screen.findByRole('table');
    await userEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await waitFor(() => expect(api.ultima().get('pageIndex')).toBe('1'));
    expect(api.opcoesChamadas).toBe(1);
    expect(
      within(screen.getByRole('navigation', { name: 'Paginação do histórico' })).getByText('Página 2 de 2'),
    ).toBeInTheDocument();
  });
});
