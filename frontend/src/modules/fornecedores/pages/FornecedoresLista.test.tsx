import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Fornecedor } from '@/interfaces/fornecedores';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import {
  CIMENTO,
  erro500,
  fornecedor,
  FORNECEDORES_TRES,
  fornecedoresApi,
  MADEIREIRA,
  PEDREIRA,
  ROTA,
} from '@/test/fornecedores';

const linha = (tabela: HTMLElement, nome: string) => within(tabela).getByText(nome).closest('tr') as HTMLElement;

async function abrir(lista: Fornecedor[] = FORNECEDORES_TRES) {
  const api = fornecedoresApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  if (lista.length > 0) await screen.findByRole('table');
  else await screen.findByText('Nenhum fornecedor cadastrado');
  return api;
}

const valorDoCartao = (rotulo: string) => screen.getByText(rotulo).nextElementSibling;

describe('Fornecedores - quatro estados', () => {
  it('carregando: mostra a espera e esconde o botão de adicionar; ao chegar, mostra a tabela', async () => {
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/fornecedores`, async () => {
        await portao;
        return HttpResponse.json(FORNECEDORES_TRES);
      }),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Carregando fornecedores…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar' })).not.toBeInTheDocument();
    expect(valorDoCartao('Fornecedores ativos')).toHaveTextContent('—');
    liberar();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
  });

  it('vazia: instrução e botão de adicionar, sem tabela nem erro', async () => {
    await abrir([]);

    expect(screen.getByText(/Cadastre o primeiro/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar fornecedor' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
    await waitFor(() => expect(valorDoCartao('Fornecedores ativos')).toHaveTextContent('0'));
  });

  it('vazia: o botão do estado vazio abre o diálogo de novo fornecedor', async () => {
    await abrir([]);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Adicionar fornecedor' }));

    expect(await screen.findByRole('dialog', { name: 'Adicionar fornecedor' })).toBeInTheDocument();
  });

  it('erro 500: mensagem com o código do suporte, sem botão de adicionar; "Tentar novamente" recarrega', async () => {
    let falhar = true;
    const api = fornecedoresApi(FORNECEDORES_TRES);
    server.use(
      http.get(`${API}/fornecedores`, () => (falhar ? erro500('req-forn-1') : HttpResponse.json(FORNECEDORES_TRES))),
      ...api.handlers.slice(1),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Código para o suporte: req-forn-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    falhar = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
  });

  it('sucesso: colunas, dados, "—" para o que é null e situação como selo', async () => {
    await abrir();
    const tabela = screen.getByRole('table');

    for (const coluna of ['Fornecedor', 'Categoria', 'Contato', 'CNPJ/CPF', 'Status', 'Ações']) {
      expect(within(tabela).getByRole('columnheader', { name: coluna })).toBeInTheDocument();
    }
    const cimento = linha(tabela, CIMENTO.nome);
    expect(cimento).toHaveTextContent('Cimento');
    expect(cimento).toHaveTextContent('vendas@cimentoforte.example.com');
    expect(cimento).toHaveTextContent('12.345.678/0001-95');
    expect(cimento).toHaveTextContent('Ativo');

    const pedreira = linha(tabela, PEDREIRA.nome);
    expect(within(pedreira).getAllByText('—')).toHaveLength(3);
    expect(pedreira).toHaveTextContent('Ativo');

    const madeireira = linha(tabela, MADEIREIRA.nome);
    expect(madeireira).toHaveTextContent('Inativo');
    expect(within(madeireira).queryByText('Ativo')).not.toBeInTheDocument();
  });

  it('cada linha tem Editar e Remover com o nome do fornecedor', async () => {
    await abrir();

    for (const f of FORNECEDORES_TRES) {
      expect(screen.getByRole('button', { name: `Editar ${f.nome}` })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Remover ${f.nome}` })).toBeInTheDocument();
    }
  });

  it('o nome longo (e contato/categoria longos) fica inteiro no title; a célula trunca', async () => {
    const longo = 'Casa do Aço e Ferragens Industriais do Interior Paulista Sociedade Limitada';
    const contato = 'atendimento.comercial.obras.grandes@casadoaco-ferragens-industriais.example.com';
    await abrir([fornecedor({ nome: longo, contato, categoria: 'Ferragens e estruturas metálicas' })]);

    const celula = screen.getByTitle(longo);
    expect(celula.className).toContain('truncate');
    expect(screen.getByTitle(contato)).toBeInTheDocument();
    expect(screen.getByTitle('Ferragens e estruturas metálicas')).toBeInTheDocument();
  });

  it('cartão "Fornecedores ativos" conta só os ativos do cadastro', async () => {
    await abrir();

    await waitFor(() => expect(valorDoCartao('Fornecedores ativos')).toHaveTextContent('2'));
  });

  it('cartão "Fornecedores ativos" com todos inativos mostra 0 (não "—")', async () => {
    await abrir([MADEIREIRA]);

    await waitFor(() => expect(valorDoCartao('Fornecedores ativos')).toHaveTextContent('0'));
  });
});
