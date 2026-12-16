import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { estoqueApi, HISTORICO_CIMENTO, item, ITEM_ESPECIAL, OBRA_ESPECIAL, ROTA_ESPECIAL } from '@/test/estoque';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

const OBRA_COD = encodeURIComponent(OBRA_ESPECIAL);
const ITEM_COD = encodeURIComponent(ITEM_ESPECIAL);
const BASE = `/obras/${OBRA_COD}/estoque/itens`;

describe('Estoque - obraId e ids codificados em todas as chamadas', () => {
  it('lista, busca, POST, PUT, movimentação, histórico e DELETE usam encodeURIComponent', async () => {
    // Dois itens: o especial tem histórico (movimentações) e o outro é removível.
    const especial = item({ id: ITEM_ESPECIAL, nome: 'Item especial', obraId: OBRA_ESPECIAL });
    const removivel = item({ id: 'item&livre?', nome: 'Item livre', obraId: OBRA_ESPECIAL, quantidadeAtual: 0 });
    const api = estoqueApi([especial, removivel], {
      [ITEM_ESPECIAL]: HISTORICO_CIMENTO.map((m) => ({ ...m, itemId: ITEM_ESPECIAL })),
    });
    server.use(...api.handlers);
    renderApp(ROTA_ESPECIAL, 'Admin');
    await screen.findByRole('table');
    const u = userEvent.setup();

    // Busca
    await u.type(screen.getByLabelText('Buscar'), 'livre');
    await waitFor(() => expect(api.caminhos).toContain(`${BASE}?busca=livre`));
    await u.clear(screen.getByLabelText('Buscar'));
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
    await screen.findByRole('button', { name: 'Editar Item especial' });

    // POST do item
    await u.click(screen.getByRole('button', { name: 'Adicionar item' }));
    let dialog = await screen.findByRole('dialog', { name: 'Adicionar item' });
    fireEvent.change(within(dialog).getByLabelText('Nome'), { target: { value: 'Novo' } });
    fireEvent.change(within(dialog).getByLabelText('Unidade'), { target: { value: 'un' } });
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar item' }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // PUT
    await u.click(screen.getByRole('button', { name: 'Editar Item especial' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar item' });
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(api.puts).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // POST da movimentação
    await u.click(screen.getByRole('button', { name: 'Registrar movimentação de Item especial' }));
    dialog = await screen.findByRole('dialog', { name: 'Registrar movimentação' });
    fireEvent.change(within(dialog).getByLabelText(/^Quantidade/), { target: { value: '5' } });
    await u.click(within(dialog).getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(api.movimentacoesEnviadas).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Histórico
    await u.click(screen.getByRole('button', { name: 'Histórico de Item especial' }));
    dialog = await screen.findByRole('dialog', { name: 'Histórico de Item especial' });
    await within(dialog).findByRole('table');
    await u.click(within(dialog).getAllByRole('button', { name: 'Fechar' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // DELETE
    await u.click(screen.getByRole('button', { name: 'Remover Item livre' }));
    dialog = await screen.findByRole('dialog', { name: 'Remover item' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(api.deletes).toHaveLength(1));

    // O que o servidor viu: ids decodificados corretos e caminhos brutos codificados.
    expect(api.puts[0]?.id).toBe(ITEM_ESPECIAL);
    expect(api.movimentacoesEnviadas[0]?.itemId).toBe(ITEM_ESPECIAL);
    expect(api.deletes[0]).toBe('item&livre?');
    expect(api.caminhos).toContain(`${BASE}/${ITEM_COD}`);
    expect(api.caminhos).toContain(`${BASE}/${ITEM_COD}/movimentacoes`);
    expect(api.caminhos).toContain(`${BASE}/${encodeURIComponent('item&livre?')}`);
    for (const caminho of api.caminhos) {
      expect(caminho.startsWith(`${BASE}`)).toBe(true);
      // Nenhum caractere especial cru no caminho (a query da busca começa depois do primeiro `?`).
      const [caminhoSemQuery = ''] = caminho.split('?');
      expect(caminhoSemQuery).not.toMatch(/[&#\s]/);
    }
  });
});
