import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Obra } from '@/interfaces/obra';
import { renderApp } from '@/test/helpers';
import { obra, obrasApi } from '@/test/obrasAdmin';
import { server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 120;
const PAGE_SIZE = 50;
const idDe = (i: number) => `80000000-0000-0000-0000-${String(i).padStart(12, '0')}`;
const nomeDe = (i: number) => `Obra ${String(i).padStart(3, '0')}`;

/** Mais nova primeiro (ordem do backend): índice 0 é a mais nova. Quatro em cada situação, endereço e datas variando. */
const centoEVinte: Obra[] = Array.from({ length: TOTAL }, (_, i) =>
  obra({
    id: idDe(i),
    nome: nomeDe(i),
    endereco: i % 4 === 0 ? null : `Rua ${i}, ${i * 3}`,
    dataInicio: i % 3 === 0 ? null : '2026-03-01',
    dataPrevisaoTermino: i % 5 === 0 ? null : '2026-12-15',
    status: (['EmAndamento', 'Concluida', 'Pausada'] as const)[i % 3] as Obra['status'],
    valorContratado: 100000 + i,
  }),
);

const cards = () => Array.from(document.querySelectorAll('main ul > li'));
const botoesEditar = () => document.querySelectorAll('button[aria-label^="Editar "]');
const nav = () => screen.getByRole('navigation', { name: 'Paginação das obras' });

describe('Obras admin - lista cheia (120 obras, 3 páginas)', () => {
  it('página 1: 50 cards, cada um com o seu "Editar"; a navegação mostra o total e a página', async () => {
    server.use(...obrasApi(centoEVinte).handlers);
    renderApp('/admin', 'Admin');

    await screen.findByRole('heading', { name: nomeDe(0) }, { timeout: 8000 });
    expect(cards()).toHaveLength(PAGE_SIZE);
    expect(botoesEditar()).toHaveLength(PAGE_SIZE);
    expect(document.querySelector(`button[aria-label="Editar ${nomeDe(49)}"]`)).not.toBeNull();
    expect(document.querySelector(`button[aria-label="Editar ${nomeDe(50)}"]`)).toBeNull();
    expect(nav()).toHaveTextContent('120 obras');
    expect(nav()).toHaveTextContent('Página 1 de 3');
    expect(screen.getAllByRole('button', { name: 'Nova obra' })).toHaveLength(1);
  }, 10000);

  it('percorre as 3 páginas (50, 50 e 20 cards) e na última "Próxima" fica desabilitada', async () => {
    server.use(...obrasApi(centoEVinte).handlers);
    renderApp('/admin', 'Admin');

    await screen.findByRole('heading', { name: nomeDe(0) }, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: nomeDe(50) }, { timeout: 8000 });
    expect(cards()).toHaveLength(PAGE_SIZE);
    expect(nav()).toHaveTextContent('Página 2 de 3');

    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: nomeDe(100) }, { timeout: 8000 });
    expect(cards()).toHaveLength(TOTAL - 2 * PAGE_SIZE);
    expect(botoesEditar()).toHaveLength(TOTAL - 2 * PAGE_SIZE);
    expect(nav()).toHaveTextContent('Página 3 de 3');
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled();
  }, 10000);

  it('edita a última obra da última página: abre preenchida e o PUT vai com o id dela', async () => {
    const api = obrasApi(centoEVinte);
    server.use(...api.handlers);
    renderApp('/admin', 'Admin');

    await screen.findByRole('heading', { name: nomeDe(0) }, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: nomeDe(50) }, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: nomeDe(119) }, { timeout: 8000 });

    fireEvent.click(document.querySelector(`button[aria-label="Editar ${nomeDe(119)}"]`) as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Editar obra' });
    expect(within(dialog).getByLabelText('Nome')).toHaveValue(nomeDe(119));
    expect(within(dialog).getByLabelText('Valor contratado (R$)')).toHaveValue('100119,00');
    expect(within(dialog).getByLabelText('Situação')).toHaveValue('pausada');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.id).toBe(idDe(119));
    expect(api.puts[0]?.body.status).toBe('pausada');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(nav()).toHaveTextContent('Página 3 de 3'));
  }, 10000);

  it('criar com a lista cheia (na página 3) volta à página 1 e o total passa a 121 em 3 páginas', async () => {
    const api = obrasApi(centoEVinte);
    server.use(...api.handlers);
    renderApp('/admin', 'Admin');

    await screen.findByRole('heading', { name: nomeDe(0) }, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: nomeDe(50) }, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: nomeDe(100) }, { timeout: 8000 });

    fireEvent.click(screen.getByRole('button', { name: 'Nova obra' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova obra' });
    fireEvent.change(within(dialog).getByLabelText('Nome'), { target: { value: 'Obra Recém-criada' } });
    fireEvent.change(within(dialog).getByLabelText('Valor contratado (R$)'), { target: { value: '321,00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await screen.findByRole('heading', { name: 'Obra Recém-criada' }, { timeout: 8000 })).toBeInTheDocument();
    await waitFor(() => expect(nav()).toHaveTextContent('Página 1 de 3'));
    expect(nav()).toHaveTextContent('121 obras');
    expect(cards()).toHaveLength(PAGE_SIZE);
    expect(cards()[0]?.textContent).toContain('Obra Recém-criada');
    expect(api.posts).toHaveLength(1);
  }, 10000);

  it('limites do backend na tela: nome de 150, endereço de 255 e valor de R$ 999.999.999.999,99 cabem no card e no diálogo', async () => {
    const nome = 'N'.repeat(150);
    const endereco = 'E'.repeat(255);
    const maxima = obra({ id: idDe(900), nome, endereco, valorContratado: 999_999_999_999.99 });
    server.use(...obrasApi([maxima]).handlers);
    renderApp('/admin', 'Admin');

    expect(await screen.findByRole('heading', { name: nome })).toBeInTheDocument();
    expect(screen.getByText(endereco)).toBeInTheDocument();
    expect(screen.getByText(/999\.999\.999\.999,99/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `Editar ${nome}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar obra' });
    expect(within(dialog).getByLabelText('Nome')).toHaveValue(nome);
    expect(within(dialog).getByLabelText('Endereço')).toHaveValue(endereco);
    expect(within(dialog).getByLabelText('Valor contratado (R$)')).toHaveValue('999999999999,99');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Obra atualizada.')).toBeInTheDocument();
  }, 10000);
});
