import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Prestador } from '@/interfaces/prestadores';
import { renderApp } from '@/test/helpers';
import {
  CARLOS,
  erro500,
  erroJson,
  JOAO,
  MARCOS,
  OBRA_ID,
  prestador,
  PRESTADORES_TRES,
  prestadoresApi,
  ROTA,
} from '@/test/prestadores';
import { API, server } from '@/test/server';

const linha = (tabela: HTMLElement, nome: string) => within(tabela).getByText(nome).closest('tr') as HTMLElement;

async function abrir(lista: Prestador[] = PRESTADORES_TRES) {
  const api = prestadoresApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  if (lista.length > 0) await screen.findByRole('table');
  else await screen.findByText('Nenhum prestador cadastrado nesta obra');
  return api;
}

const valorDoCartao = () => screen.getByText('Total contratado').nextElementSibling as HTMLElement;
const dicaDoCartao = () => valorDoCartao().nextElementSibling as HTMLElement | null;

describe('Prestadores - quatro estados', () => {
  it('carregando: mostra a espera e esconde o botão de adicionar; ao chegar, mostra a tabela', async () => {
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras/:obraId/prestadores`, async () => {
        await portao;
        return HttpResponse.json(PRESTADORES_TRES);
      }),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Carregando prestadores…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar' })).not.toBeInTheDocument();
    expect(valorDoCartao()).toHaveTextContent('—');
    liberar();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
  });

  it('vazia: instrução e botão de adicionar, sem tabela, sem erro e sem "Limpar busca"', async () => {
    await abrir([]);

    expect(screen.getByText(/Cadastre o primeiro/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar prestador' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpar busca' })).not.toBeInTheDocument();
    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('R$ 0,00'));
    expect(dicaDoCartao()).toHaveTextContent('0 prestadores');
  });

  it('vazia: o botão do estado vazio abre o diálogo de novo prestador', async () => {
    await abrir([]);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Adicionar prestador' }));

    expect(await screen.findByRole('dialog', { name: 'Adicionar prestador' })).toBeInTheDocument();
  });

  it('vazia por busca: mensagem própria (não a do cadastro vazio) e "Limpar busca" restaura a lista', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'zzzz');
    expect(await screen.findByText('Nenhum prestador com essa busca')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum prestador cadastrado nesta obra')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Buscar')).toHaveValue('zzzz');

    await u.click(screen.getByRole('button', { name: 'Limpar busca' }));

    expect(screen.getByLabelText('Buscar')).toHaveValue('');
    expect(await screen.findByRole('table')).toBeInTheDocument();
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
  });

  it('erro 500: mensagem com o código do suporte, sem botão de adicionar; "Tentar novamente" recarrega', async () => {
    let falhar = true;
    server.use(
      http.get(`${API}/obras/:obraId/prestadores`, () =>
        falhar ? erro500('req-prest-1') : HttpResponse.json(PRESTADORES_TRES),
      ),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Código para o suporte: req-prest-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    falhar = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
  });

  it.each([
    [404, 'obra inexistente'],
    [403, 'sem acesso à obra'],
  ])('%s (%s): aviso "Obra não encontrada ou sem acesso" com link "Voltar às obras" para /admin', async (status) => {
    server.use(http.get(`${API}/obras/:obraId/prestadores`, () => erroJson(status)));
    renderApp(ROTA, 'Admin');

    const aviso = await screen.findByText(/Obra não encontrada ou sem acesso/);
    expect(aviso).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Voltar às obras' });
    expect(link).toHaveAttribute('href', '/admin');
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('sucesso: colunas, dados, "—" para o que é null e valor formatado em reais', async () => {
    await abrir();
    const tabela = screen.getByRole('table');

    for (const coluna of ['Prestador', 'Função', 'Valor do contrato', 'Ações']) {
      expect(within(tabela).getByRole('columnheader', { name: coluna })).toBeInTheDocument();
    }
    const carlos = linha(tabela, CARLOS.nome);
    expect(carlos).toHaveTextContent('Pedreiro');
    expect(carlos).toHaveTextContent('R$ 15.000,50');

    const joao = linha(tabela, JOAO.nome);
    expect(within(joao).getAllByText('—')).toHaveLength(2);
    expect(joao).not.toHaveTextContent('R$');

    expect(linha(tabela, MARCOS.nome)).toHaveTextContent('R$ 22.300,90');
  });

  it('o valor fica alinhado à direita (célula e cabeçalho)', async () => {
    await abrir();
    const tabela = screen.getByRole('table');

    expect(within(tabela).getByRole('columnheader', { name: 'Valor do contrato' }).className).toContain('text-right');
    const celula = within(linha(tabela, CARLOS.nome)).getByText('R$ 15.000,50');
    expect(celula.className).toContain('text-right');
  });

  it('a lista chega ordenada como o servidor manda (por nome)', async () => {
    await abrir();

    const nomes = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0]?.textContent);
    expect(nomes).toEqual(['Carlos Pedreiro', 'Eletricista Marcos Souza', 'João Ajudante']);
  });

  it('cada linha tem Editar e Remover com o nome do prestador', async () => {
    await abrir();

    for (const p of PRESTADORES_TRES) {
      expect(screen.getByRole('button', { name: `Editar ${p.nome}` })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Remover ${p.nome}` })).toBeInTheDocument();
    }
  });

  it('o nome longo (e a função longa) ficam inteiros no title; a célula trunca', async () => {
    const longo = 'Construções e Instalações Prediais do Interior Paulista Prestação de Serviços Especializados Ltda';
    const funcao = 'Instalações hidráulicas e sanitárias de grande porte';
    await abrir([prestador({ nome: longo, funcao })]);

    const celula = screen.getByTitle(longo);
    expect(celula.className).toContain('truncate');
    expect(screen.getByTitle(funcao).className).toContain('truncate');
  });

  it('o valor máximo do contrato (R$ 999.999.999.999,99) é exibido por inteiro', async () => {
    await abrir([prestador({ valorContrato: 999999999999.99 })]);

    expect(within(screen.getByRole('table')).getByText('R$ 999.999.999.999,99')).toBeInTheDocument();
  });
});

describe('Prestadores - cartão "Total contratado"', () => {
  it('soma o valor de contrato da lista inteira, sem os nulos, e conta os prestadores da obra', async () => {
    await abrir();

    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('R$ 37.301,40'));
    expect(dicaDoCartao()).toHaveTextContent('3 prestadores');
  });

  it('com um só prestador, a dica fica no singular: "1 prestador"', async () => {
    await abrir([CARLOS]);

    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('R$ 15.000,50'));
    expect(dicaDoCartao()).toHaveTextContent(/^1 prestador$/);
  });

  it('todos sem valor: total R$ 0,00 (não "—")', async () => {
    await abrir([JOAO]);

    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('R$ 0,00'));
  });

  it('soma em centavos, sem erro de ponto flutuante (0,1 + 0,2 = R$ 0,30)', async () => {
    await abrir([
      prestador({ id: '50000000-0000-0000-0000-0000000000b1', nome: 'A', valorContrato: 0.1 }),
      prestador({ id: '50000000-0000-0000-0000-0000000000b2', nome: 'B', valorContrato: 0.2 }),
    ]);

    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('R$ 0,30'));
    expect(valorDoCartao()).not.toHaveTextContent('0,31');
  });

  it('o total não muda ao buscar (vem da lista inteira da obra); a lista filtrada sim', async () => {
    const api = await abrir();
    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('R$ 37.301,40'));

    await userEvent.setup().type(screen.getByLabelText('Buscar'), 'carlos');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?busca=carlos'));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(valorDoCartao()).toHaveTextContent('R$ 37.301,40');
    expect(dicaDoCartao()).toHaveTextContent('3 prestadores');
  });

  it('busca sem resultado: o cartão continua com o total da obra', async () => {
    await abrir();
    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('R$ 37.301,40'));

    await userEvent.setup().type(screen.getByLabelText('Buscar'), 'zzzz');
    expect(await screen.findByText('Nenhum prestador com essa busca')).toBeInTheDocument();
    expect(valorDoCartao()).toHaveTextContent('R$ 37.301,40');
  });

  it('o cartão acompanha as mudanças: adicionar um prestador com valor soma ao total', async () => {
    const api = await abrir();
    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('R$ 37.301,40'));
    const u = userEvent.setup();

    await u.click(screen.getByRole('button', { name: 'Adicionar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar prestador' });
    await u.type(within(dialog).getByLabelText('Nome'), 'Gesseiro Lima');
    await u.type(within(dialog).getByLabelText('Valor do contrato (R$)'), '8000');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar prestador' }));

    await waitFor(() => expect(api.posts).toHaveLength(1));
    await waitFor(() => expect(valorDoCartao()).toHaveTextContent('R$ 45.301,40'));
    expect(dicaDoCartao()).toHaveTextContent('4 prestadores');
  });

  it('a obra da rota vai em toda chamada da lista', async () => {
    const api = await abrir();

    expect(api.obras.length).toBeGreaterThan(0);
    expect(new Set(api.obras)).toEqual(new Set([OBRA_ID]));
  });
});
