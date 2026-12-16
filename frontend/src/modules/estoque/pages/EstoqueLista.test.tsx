import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { EstoqueItem } from '@/interfaces/estoque';
import { AREIA, CIMENTO, erro500, erroJson, estoqueApi, item, ITENS_TRES, OBRA_ID, ROTA, TINTA } from '@/test/estoque';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const linha = (tabela: HTMLElement, nome: string) => within(tabela).getByText(nome).closest('tr') as HTMLElement;

async function abrir(lista: EstoqueItem[] = ITENS_TRES) {
  const api = estoqueApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  if (lista.length > 0) await screen.findByRole('table');
  else await screen.findByText('Nenhum item em estoque nesta obra');
  return api;
}

const valorDoCartao = () => screen.getByText('Itens em estoque').nextElementSibling as HTMLElement;

describe('Estoque - quatro estados', () => {
  it('carregando: mostra a espera e esconde "Adicionar item"; ao chegar, mostra a tabela', async () => {
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras/:obraId/estoque/itens`, async () => {
        await portao;
        return HttpResponse.json(ITENS_TRES);
      }),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Carregando itens do estoque…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar item' })).not.toBeInTheDocument();
    expect(valorDoCartao()).toHaveTextContent('—');
    liberar();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar item' })).toBeInTheDocument();
  });

  it('vazia: instrução e botão de adicionar, sem tabela, sem erro e sem "Limpar busca"', async () => {
    await abrir([]);

    expect(screen.getByText(/Adicione o primeiro material/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Adicionar item' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpar busca' })).not.toBeInTheDocument();
    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('0'));
  });

  it('vazia: o botão do estado vazio abre o diálogo de novo item', async () => {
    await abrir([]);
    const botoes = screen.getAllByRole('button', { name: 'Adicionar item' });
    await userEvent.setup().click(botoes[botoes.length - 1] as HTMLElement);

    expect(await screen.findByRole('dialog', { name: 'Adicionar item' })).toBeInTheDocument();
  });

  it('vazia por busca: mensagem própria e "Limpar busca" restaura a lista', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'zzzz');
    expect(await screen.findByText('Nenhum item com essa busca')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum item em estoque nesta obra')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Buscar')).toHaveValue('zzzz');

    await u.click(screen.getByRole('button', { name: 'Limpar busca' }));

    expect(screen.getByLabelText('Buscar')).toHaveValue('');
    expect(await screen.findByRole('table')).toBeInTheDocument();
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
  });

  it('erro 500: código do suporte, sem "Adicionar item"; "Tentar novamente" recarrega', async () => {
    let falhar = true;
    server.use(
      http.get(`${API}/obras/:obraId/estoque/itens`, () =>
        falhar ? erro500('req-estoque-1') : HttpResponse.json(ITENS_TRES),
      ),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Código para o suporte: req-estoque-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar item' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    falhar = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar item' })).toBeInTheDocument();
  });

  it.each([
    [404, 'obra inexistente'],
    [403, 'sem acesso à obra'],
  ])('%s (%s): aviso com link "Voltar às obras" para /admin', async (status) => {
    server.use(http.get(`${API}/obras/:obraId/estoque/itens`, () => erroJson(status)));
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText(/Obra não encontrada ou sem acesso/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar às obras' })).toHaveAttribute('href', '/admin');
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar item' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('sucesso: colunas, unidade, quantidade à direita formatada em pt-BR e saldo zero', async () => {
    await abrir([
      CIMENTO,
      item({ id: 'b1', nome: 'Brita', unidade: 'm³', quantidadeAtual: 1250.5 }),
      item({ id: 'b2', nome: 'Vergalhão', unidade: 'barra', quantidadeAtual: 9999999999.99 }),
      TINTA,
    ]);
    const tabela = screen.getByRole('table');

    for (const coluna of ['Item', 'Unidade', 'Quantidade atual', 'Ações']) {
      expect(within(tabela).getByRole('columnheader', { name: coluna })).toBeInTheDocument();
    }
    expect(within(tabela).getByRole('columnheader', { name: 'Quantidade atual' }).className).toContain('text-right');

    const cimento = linha(tabela, CIMENTO.nome);
    expect(cimento).toHaveTextContent('saco');
    const celulas = within(cimento).getAllByRole('cell');
    expect(celulas[2]).toHaveTextContent(/^120$/);
    expect(celulas[2]?.className).toContain('text-right');

    expect(within(linha(tabela, 'Brita')).getAllByRole('cell')[2]).toHaveTextContent(/^1\.250,5$/);
    expect(within(linha(tabela, 'Vergalhão')).getAllByRole('cell')[2]).toHaveTextContent(/^9\.999\.999\.999,99$/);
    expect(within(linha(tabela, TINTA.nome)).getAllByRole('cell')[2]).toHaveTextContent(/^0$/);
  });

  it('a lista chega na ordem do servidor (por nome)', async () => {
    await abrir();

    const nomes = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0]?.textContent);
    expect(nomes).toEqual(['Areia média lavada', 'Cimento CP-II', 'Tinta acrílica branca 18 L']);
  });

  it('cada linha tem as quatro ações com o nome do item', async () => {
    await abrir();

    for (const i of ITENS_TRES) {
      expect(screen.getByRole('button', { name: `Registrar movimentação de ${i.nome}` })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Histórico de ${i.nome}` })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Editar ${i.nome}` })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Remover ${i.nome}` })).toBeInTheDocument();
    }
  });

  it('o nome longo fica inteiro no title e a célula trunca', async () => {
    const longo = 'Areia média lavada para assentamento de alvenaria estrutural e revestimentos internos e externos';
    await abrir([item({ nome: longo })]);

    const celula = screen.getByTitle(longo);
    expect(celula.className).toContain('truncate');
  });
});

describe('Estoque - cartão "Itens em estoque"', () => {
  it('conta os itens da obra', async () => {
    await abrir();

    await waitFor(() => expect(valorDoCartao()).toHaveTextContent(/^3$/));
  });

  it('não encolhe ao buscar (conta a lista inteira), nem com busca sem resultado', async () => {
    const api = await abrir();
    await waitFor(() => expect(valorDoCartao()).toHaveTextContent(/^3$/));
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'cimento');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?busca=cimento'));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(valorDoCartao()).toHaveTextContent(/^3$/);

    await u.clear(screen.getByLabelText('Buscar'));
    await u.type(screen.getByLabelText('Buscar'), 'zzzz');
    expect(await screen.findByText('Nenhum item com essa busca')).toBeInTheDocument();
    expect(valorDoCartao()).toHaveTextContent(/^3$/);
  });

  it('a lista sem filtro e o cartão compartilham uma só requisição inicial', async () => {
    const api = await abrir();

    await waitFor(() => expect(valorDoCartao()).toHaveTextContent(/^3$/));
    expect(api.consultas).toEqual(['']);
  });
});

describe('Estoque - busca e codificação das rotas', () => {
  it('debounce: digitar rápido manda uma só consulta com o texto final aparado; nunca `?busca=` vazio', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), '  cim ');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?busca=cim'));
    expect(api.consultas.filter((q) => q !== '')).toEqual(['?busca=cim']);

    await u.clear(screen.getByLabelText('Buscar'));
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
    expect(api.consultas.some((q) => /busca=(&|$)/.test(q))).toBe(false);
  });

  it('a busca filtra por nome ou unidade e a lista mostra só o resultado', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'm³');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(`?busca=${encodeURIComponent('m³')}`));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(within(screen.getByRole('table')).getByText(AREIA.nome)).toBeInTheDocument();
  });

  it('a obra da rota vai em toda chamada', async () => {
    const api = await abrir();

    expect(api.caminhos.length).toBeGreaterThan(0);
    for (const caminho of api.caminhos) {
      expect(caminho.startsWith(`/obras/${OBRA_ID}/estoque/itens`)).toBe(true);
    }
  });
});
