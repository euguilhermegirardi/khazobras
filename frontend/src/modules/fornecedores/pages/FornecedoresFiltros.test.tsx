import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Fornecedor } from '@/interfaces/fornecedores';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';
import { CIMENTO, CIMENTO_CAIXA, fornecedoresApi, MADEIREIRA, PEDREIRA, ROTA } from '@/test/fornecedores';

const LISTA = [CIMENTO, CIMENTO_CAIXA, PEDREIRA, MADEIREIRA];

async function abrir(lista: Fornecedor[] = LISTA) {
  const api = fornecedoresApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

const ultima = (api: { consultas: string[] }) => api.consultas[api.consultas.length - 1];
const nomesNaTabela = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0]?.textContent);
const opcoesDe = (rotulo: string) =>
  within(screen.getByLabelText(rotulo))
    .getAllByRole('option')
    .map((o) => o.textContent);

describe('Fornecedores - filtros', () => {
  it('abre sem filtro: um único GET sem query (a lista e o resumo compartilham a requisição)', async () => {
    const api = await abrir();

    expect(api.consultas).toEqual(['']);
  });

  it('busca: com debounce, uma única requisição `?busca=` depois da pausa, nunca uma por tecla', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'madeireira');
    await waitFor(() => expect(ultima(api)).toBe('?busca=madeireira'));
    await waitFor(() => expect(nomesNaTabela()).toEqual(['Madeireira Boa Vista']));
    expect(api.consultas.filter((q) => q !== '')).toEqual(['?busca=madeireira']);
  });

  it('busca com espaços nas pontas é aparada; só espaços não envia `busca`', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), '  boa  ');
    await waitFor(() => expect(ultima(api)).toBe('?busca=boa'));

    await u.clear(screen.getByLabelText('Buscar'));
    await u.type(screen.getByLabelText('Buscar'), '   ');
    await waitFor(() => expect(ultima(api)).toBe(''));
    expect(api.consultas.some((q) => /busca=(&|$)/.test(q))).toBe(false);
  });

  it('situação: "Todos" não envia `ativo`; Ativos e Inativos enviam true/false; nunca `ativo=` vazio', async () => {
    const api = await abrir();
    const u = userEvent.setup();
    const situacao = () => screen.getByLabelText('Situação');

    expect(situacao()).toHaveValue('todos');
    expect(
      within(situacao())
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Todos', 'Ativos', 'Inativos']);

    await u.selectOptions(situacao(), 'ativos');
    await waitFor(() => expect(ultima(api)).toBe('?ativo=true'));
    await waitFor(() => expect(nomesNaTabela()).not.toContain('Madeireira Boa Vista'));

    await u.selectOptions(situacao(), 'inativos');
    await waitFor(() => expect(ultima(api)).toBe('?ativo=false'));
    await waitFor(() => expect(nomesNaTabela()).toEqual(['Madeireira Boa Vista']));

    await u.selectOptions(situacao(), 'todos');
    await waitFor(() => expect(ultima(api)).toBe(''));
    await waitFor(() => expect(nomesNaTabela()).toHaveLength(4));
    expect(api.consultas.some((q) => /ativo=(&|$)/.test(q))).toBe(false);
  });

  it('categoria: as opções vêm do cadastro inteiro, sem repetir por caixa, em ordem; filtrar envia `?categoria=`', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    expect(opcoesDe('Categoria')).toEqual(['Todas', 'Cimento', 'Madeira']);

    await u.selectOptions(screen.getByLabelText('Categoria'), 'Madeira');
    await waitFor(() => expect(ultima(api)).toBe('?categoria=Madeira'));
    await waitFor(() => expect(nomesNaTabela()).toEqual(['Madeireira Boa Vista']));
  });

  it('categoria: as opções não encolhem quando a lista é filtrada', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Categoria'), 'Madeira');
    await waitFor(() => expect(nomesNaTabela()).toEqual(['Madeireira Boa Vista']));
    expect(opcoesDe('Categoria')).toEqual(['Todas', 'Cimento', 'Madeira']);

    await u.selectOptions(screen.getByLabelText('Situação'), 'ativos');
    await waitFor(() => expect(ultima(api)).toBe('?ativo=true&categoria=Madeira'));
    await waitFor(() => expect(screen.getByText('Nenhum fornecedor com esses filtros')).toBeInTheDocument());
    expect(opcoesDe('Categoria')).toEqual(['Todas', 'Cimento', 'Madeira']);
  });

  it('a categoria "Cimento" também traz o fornecedor cadastrado como "cimento" (sem diferenciar caixa)', async () => {
    const api = await abrir();

    await userEvent.setup().selectOptions(screen.getByLabelText('Categoria'), 'Cimento');
    await waitFor(() => expect(ultima(api)).toBe('?categoria=Cimento'));
    await waitFor(() => expect(nomesNaTabela()).toEqual(['Cimento Forte Ltda', 'Depósito Central']));
  });

  it('filtros combinados mandam os três parâmetros', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Situação'), 'ativos');
    await u.selectOptions(screen.getByLabelText('Categoria'), 'Cimento');
    await u.type(screen.getByLabelText('Buscar'), 'forte');

    await waitFor(() => expect(ultima(api)).toBe('?busca=forte&ativo=true&categoria=Cimento'));
    await waitFor(() => expect(nomesNaTabela()).toEqual(['Cimento Forte Ltda']));
  });

  it('o cartão "Fornecedores ativos" não muda ao filtrar (vem do cadastro inteiro)', async () => {
    const api = await abrir();
    const cartao = () => screen.getByText('Fornecedores ativos').nextElementSibling;
    await waitFor(() => expect(cartao()).toHaveTextContent('3'));

    await userEvent.setup().selectOptions(screen.getByLabelText('Situação'), 'inativos');
    await waitFor(() => expect(ultima(api)).toBe('?ativo=false'));
    await waitFor(() => expect(nomesNaTabela()).toEqual(['Madeireira Boa Vista']));
    expect(cartao()).toHaveTextContent('3');
  });

  it('sem resultado por filtro: mensagem própria (não a do cadastro vazio) e "Limpar filtros" restaura tudo', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'zzzz');
    expect(await screen.findByText('Nenhum fornecedor com esses filtros')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum fornecedor cadastrado')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    // Os filtros continuam na tela para a pessoa poder ajustá-los.
    expect(screen.getByLabelText('Buscar')).toHaveValue('zzzz');

    await u.selectOptions(screen.getByLabelText('Situação'), 'ativos');
    await u.click(await screen.findByRole('button', { name: 'Limpar filtros' }));

    expect(screen.getByLabelText('Buscar')).toHaveValue('');
    expect(screen.getByLabelText('Situação')).toHaveValue('todos');
    expect(screen.getByLabelText('Categoria')).toHaveValue('');
    await waitFor(() => expect(nomesNaTabela()).toHaveLength(4));
    await waitFor(() => expect(ultima(api)).toBe(''));
  });
});
