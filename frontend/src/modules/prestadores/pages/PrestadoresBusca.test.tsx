import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { CARLOS, JOAO, MARCOS, OBRA_ID, PRESTADORES_TRES, prestadoresApi, ROTA } from '@/test/prestadores';
import { server } from '@/test/server';

async function abrir() {
  const api = prestadoresApi(PRESTADORES_TRES);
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

describe('Prestadores - busca', () => {
  it('abre sem busca: um único GET sem query (a lista e o cartão compartilham a requisição)', async () => {
    const api = await abrir();

    expect(api.consultas).toEqual(['']);
  });

  it('com debounce: uma única requisição `?busca=` depois da pausa, nunca uma por tecla', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'eletricista');
    await waitFor(() => expect(ultima(api)).toBe('?busca=eletricista'));
    await waitFor(() => expect(nomesNaTabela()).toEqual([MARCOS.nome]));
    expect(api.consultas.filter((q) => q !== '')).toEqual(['?busca=eletricista']);
  });

  it('nada é pedido antes dos 300 ms de pausa', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'car');
    // Logo após a última tecla ainda não houve nova consulta.
    expect(api.consultas).toEqual(['']);
    await waitFor(() => expect(ultima(api)).toBe('?busca=car'));
  });

  it('a busca acha pela função também (não só pelo nome)', async () => {
    const api = await abrir();

    await userEvent.setup().type(screen.getByLabelText('Buscar'), 'pedreiro');
    await waitFor(() => expect(ultima(api)).toBe('?busca=pedreiro'));
    await waitFor(() => expect(nomesNaTabela()).toEqual([CARLOS.nome]));
  });

  it('espaços nas pontas são aparados; só espaços não envia `busca` (nunca `?busca=` vazio)', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), '  joão  ');
    await waitFor(() => expect(ultima(api)).toBe(`?busca=${encodeURIComponent('joão')}`));
    await waitFor(() => expect(nomesNaTabela()).toEqual([JOAO.nome]));

    await u.clear(screen.getByLabelText('Buscar'));
    await u.type(screen.getByLabelText('Buscar'), '   ');
    await waitFor(() => expect(ultima(api)).toBe(''));
    expect(api.consultas.some((q) => /busca=(&|$)/.test(q))).toBe(false);
  });

  it('apagar a busca volta à lista inteira, sem `busca` na URL', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'carlos');
    await waitFor(() => expect(nomesNaTabela()).toEqual([CARLOS.nome]));
    await u.clear(screen.getByLabelText('Buscar'));

    // A lista inteira pode vir do cache da consulta sem busca: o que importa é nunca pedir `?busca=` vazio.
    await waitFor(() => expect(nomesNaTabela()).toHaveLength(3));
    expect(api.consultas.some((q) => /busca=(&|$)/.test(q))).toBe(false);
  });

  it('o campo aceita no máximo 150 caracteres (limite do backend)', async () => {
    await abrir();

    expect(screen.getByLabelText('Buscar')).toHaveAttribute('maxlength', '150');
  });

  it('o obraId da rota vai em TODAS as chamadas do módulo: lista, busca, POST, PUT e DELETE', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), 'carlos');
    await waitFor(() => expect(ultima(api)).toBe('?busca=carlos'));
    await waitFor(() => expect(nomesNaTabela()).toEqual([CARLOS.nome]));

    await u.click(screen.getByRole('button', { name: `Editar ${CARLOS.nome}` }));
    let dialog = await screen.findByRole('dialog', { name: 'Editar prestador' });
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(api.puts).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await u.click(screen.getByRole('button', { name: 'Adicionar' }));
    dialog = await screen.findByRole('dialog', { name: 'Adicionar prestador' });
    await u.type(within(dialog).getByLabelText('Nome'), 'Novo');
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar prestador' }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await u.click(screen.getByRole('button', { name: `Remover ${CARLOS.nome}` }));
    dialog = await screen.findByRole('dialog', { name: 'Remover prestador' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(api.deletes).toHaveLength(1));

    expect(api.chamadas).toBeGreaterThanOrEqual(5);
    expect(new Set(api.obras)).toEqual(new Set([OBRA_ID]));
  });
});
