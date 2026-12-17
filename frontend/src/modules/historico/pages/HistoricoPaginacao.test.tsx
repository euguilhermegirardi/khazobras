import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { RegistroAuditoria } from '@/interfaces/auditoria';
import { auditoriaApi, gerar, ROTA } from '@/test/auditoria';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

/** 47 registros, cada um com um autor "Pessoa NN" (00 = mais recente): 3 páginas (20 + 20 + 7). */
const quarentaESete: RegistroAuditoria[] = gerar(47).map((r, i) => ({
  ...r,
  usuarioNome: `Pessoa ${String(i).padStart(2, '0')}`,
  usuarioEmail: `pessoa${i}@example.com`,
}));

const abrir = () => {
  const api = auditoriaApi(quarentaESete);
  server.use(...api.handlers);
  renderApp(ROTA, 'Master');
  return api;
};

const proxima = () => screen.getByRole('button', { name: 'Próxima' });
const anterior = () => screen.getByRole('button', { name: 'Anterior' });
const nomes = () =>
  Array.from(document.querySelectorAll('tbody tr')).map((tr) => tr.querySelector('p')?.textContent ?? '');

describe('Histórico - paginação', () => {
  it('primeira chamada: pageIndex=0 (base zero) e pageSize=20, sem parâmetro vazio', async () => {
    const api = abrir();
    await screen.findByRole('table');

    expect(api.consultas[0]).toBe('?pageIndex=0&pageSize=20');
    expect(api.consultas.every((c) => !/=(&|$)/.test(c))).toBe(true);
  });

  it('mostra 20 registros, o total de 47, "Página 1 de 3" e Anterior travado', async () => {
    abrir();
    await screen.findByRole('table');

    expect(nomes()).toHaveLength(20);
    expect(nomes()[0]).toBe('Pessoa 00');
    expect(nomes()[19]).toBe('Pessoa 19');
    expect(screen.getByText('47 registros')).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument();
    expect(anterior()).toBeDisabled();
    expect(proxima()).toBeEnabled();
  });

  it('Próxima pede pageIndex=1 e mostra os registros 20 a 39; a terceira página tem 7 e Próxima trava', async () => {
    const api = abrir();
    await screen.findByRole('table');

    await userEvent.click(proxima());
    await waitFor(() => expect(nomes()[0]).toBe('Pessoa 20'));
    expect(api.ultima().get('pageIndex')).toBe('1');
    expect(api.ultima().get('pageSize')).toBe('20');
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();
    expect(nomes()).toHaveLength(20);

    await userEvent.click(proxima());
    await waitFor(() => expect(nomes()[0]).toBe('Pessoa 40'));
    expect(api.ultima().get('pageIndex')).toBe('2');
    expect(nomes()).toHaveLength(7);
    expect(screen.getByText('Página 3 de 3')).toBeInTheDocument();
    expect(proxima()).toBeDisabled();
    expect(anterior()).toBeEnabled();
  });

  it('Anterior volta uma página', async () => {
    const api = abrir();
    await screen.findByRole('table');
    await userEvent.click(proxima());
    await waitFor(() => expect(nomes()[0]).toBe('Pessoa 20'));

    await userEvent.click(anterior());
    await waitFor(() => expect(nomes()[0]).toBe('Pessoa 00'));
    expect(api.ultima().get('pageIndex')).toBe('0');
  });

  it('durante a próxima página: botões travados, a página anterior continua na tela (aria-busy) e depois destrava', async () => {
    const api = abrir();
    await screen.findByRole('table');

    const liberar = api.segurar();
    await userEvent.click(proxima());

    await waitFor(() => expect(proxima()).toBeDisabled());
    expect(anterior()).toBeDisabled();
    expect(nomes()[0]).toBe('Pessoa 00');
    expect(nomes()).toHaveLength(20);
    expect(screen.queryByText('Carregando histórico…')).not.toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();

    liberar();
    await waitFor(() => expect(nomes()[0]).toBe('Pessoa 20'));
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
    expect(anterior()).toBeEnabled();
  });

  it('clicar duas vezes seguidas em Próxima durante a espera pede só uma página', async () => {
    const api = abrir();
    await screen.findByRole('table');

    const liberar = api.segurar();
    await userEvent.click(proxima());
    await waitFor(() => expect(proxima()).toBeDisabled());
    fireEvent.click(proxima());
    liberar();

    await waitFor(() => expect(nomes()[0]).toBe('Pessoa 20'));
    expect(api.consultas.filter((c) => c.includes('pageIndex=2'))).toHaveLength(0);
  });

  it('qualquer filtro volta à página 0 (busca, ação, entidade e datas)', async () => {
    const api = abrir();
    await screen.findByRole('table');
    // opções precisam ter chegado para os selects aceitarem valor
    await waitFor(() => expect(api.opcoesChamadas).toBe(1));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Obra criada' })).toBeInTheDocument());

    const irParaPagina2 = async () => {
      await userEvent.click(proxima());
      await waitFor(() => expect(api.ultima().get('pageIndex')).toBe('1'));
      await screen.findByText('Página 2 de 3');
    };

    // ação
    await irParaPagina2();
    await userEvent.selectOptions(screen.getByLabelText('Ação'), 'obra_criada');
    await waitFor(() => expect(api.ultima().get('acao')).toBe('obra_criada'));
    expect(api.ultima().get('pageIndex')).toBe('0');
    await screen.findByText('Página 1 de 3');

    // entidade
    await irParaPagina2();
    await userEvent.selectOptions(screen.getByLabelText('Entidade'), 'obra');
    await waitFor(() => expect(api.ultima().get('entidade')).toBe('obra'));
    expect(api.ultima().get('pageIndex')).toBe('0');
    await screen.findByText('Página 1 de 3');

    // data
    await irParaPagina2();
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-01-01' } });
    await waitFor(() => expect(api.ultima().get('de')).toBe('2026-01-01'));
    expect(api.ultima().get('pageIndex')).toBe('0');
    await screen.findByText('Página 1 de 3');

    // busca
    await irParaPagina2();
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'pessoa' } });
    await waitFor(() => expect(api.ultima().get('busca')).toBe('pessoa'));
    expect(api.ultima().get('pageIndex')).toBe('0');
    expect(
      within(screen.getByRole('navigation', { name: 'Paginação do histórico' })).getByText('Página 1 de 3'),
    ).toBeInTheDocument();
  });

  it('"Limpar filtros" também volta à página 0', async () => {
    const api = abrir();
    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-01-01' } });
    await waitFor(() => expect(api.ultima().get('de')).toBe('2026-01-01'));
    await screen.findByText('Página 1 de 3');
    await userEvent.click(proxima());
    await waitFor(() => expect(api.ultima().get('pageIndex')).toBe('1'));

    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await waitFor(() => expect(api.ultima().has('de')).toBe(false));
    expect(api.ultima().get('pageIndex')).toBe('0');
  });

  it('o filtro que reduz o resultado mostra o novo total e uma só página', async () => {
    const api = abrir();
    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'Pessoa 07' } });

    await screen.findByText('1 registro');
    expect(screen.getByText('Página 1 de 1')).toBeInTheDocument();
    expect(proxima()).toBeDisabled();
    expect(anterior()).toBeDisabled();
    expect(api.ultima().get('busca')).toBe('Pessoa 07');
  });
});
