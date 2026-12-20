import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { obrasSeletorKey } from '@/hooks/useObrasParaSeletor';
import type { Obra } from '@/interfaces/obra';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { AURORA, erro500, erroJson, ID_OBRA_1, ID_OBRA_2, obra, obrasApi } from '@/test/obrasAdmin';
import { useAtualizarObra, useCriarObra } from '../hooks';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const user = () => userEvent.setup({ pointerEventsCheck: 0, delay: null });

const preencher = (dialog: HTMLElement, rotulo: string, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

/** Chaves reais das telas que mostram dados da obra (hooks.ts de cada módulo). */
const CHAVES_DA_OBRA = [
  ['obra', ID_OBRA_1, 'dashboard'],
  ['obra', ID_OBRA_1, 'dashboard-admin'],
  ['obra', ID_OBRA_1, 'kpis'],
  ['obra', ID_OBRA_1, 'rentabilidade'],
  ['obra', ID_OBRA_1, 'cronograma'],
  ['obra', ID_OBRA_1, 'curva-s'],
  ['obra', ID_OBRA_1, 'medicoes', 0],
] as const;
// Inclui o seletor de obras da Gestão de usuários (`obrasSeletorKey`), que também mostra o nome da obra.
const CHAVES_DE_LISTA = [
  ['obras', 0, 50],
  ['obras', 1, 50],
  obrasSeletorKey,
  ['dashboard', 'comparativo', {}],
] as const;
const CHAVE_OUTRA_OBRA = ['obra', ID_OBRA_2, 'kpis'] as const;

function clienteSemado() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const chave of [...CHAVES_DA_OBRA, ...CHAVES_DE_LISTA, CHAVE_OUTRA_OBRA]) qc.setQueryData(chave, { ok: true });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const invalidada = (chave: readonly unknown[]) => qc.getQueryState(chave)?.isInvalidated === true;
  return { qc, wrapper, invalidada };
}

const corpoPut = {
  nome: 'Residencial Aurora',
  endereco: null,
  valorContratado: 1000,
  dataInicio: null,
  dataPrevisaoTermino: null,
  status: 'pausada' as const,
};

describe('Obras admin - invalidação de cache (hooks)', () => {
  it('editar com sucesso refaz hub, comparativo e todas as telas da obra editada, e só dela', async () => {
    server.use(...obrasApi([AURORA]).handlers);
    const { wrapper, invalidada } = clienteSemado();
    const { result } = renderHook(() => useAtualizarObra(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: ID_OBRA_1, body: corpoPut });
    });

    for (const chave of CHAVES_DA_OBRA) expect(invalidada(chave), `deveria invalidar ${chave.join('/')}`).toBe(true);
    for (const chave of CHAVES_DE_LISTA) expect(invalidada(chave), `deveria invalidar ${chave.join('/')}`).toBe(true);
    expect(invalidada(CHAVE_OUTRA_OBRA)).toBe(false);
  });

  it.each([
    ['404 (obra removida)', () => erroJson(404)],
    ['500', () => erro500('req-cache-1')],
    ['400', () => erroJson(400, { errors: { Nome: ['x'] } })],
  ])('editar que falha com %s invalida do mesmo jeito (a tela reflete o servidor)', async (_caso, resposta) => {
    server.use(http.put(`${API}/obras/:id`, resposta));
    const { wrapper, invalidada } = clienteSemado();
    const { result } = renderHook(() => useAtualizarObra(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: ID_OBRA_1, body: corpoPut }).catch(() => undefined);
    });

    for (const chave of [...CHAVES_DA_OBRA, ...CHAVES_DE_LISTA]) expect(invalidada(chave)).toBe(true);
    expect(invalidada(CHAVE_OUTRA_OBRA)).toBe(false);
  });

  it('criar invalida o hub (todas as páginas) e o comparativo, e não mexe nas telas de obras já existentes', async () => {
    server.use(...obrasApi([AURORA]).handlers);
    const { wrapper, invalidada } = clienteSemado();
    const { result } = renderHook(() => useCriarObra(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        nome: 'Casa Nova',
        endereco: null,
        valorContratado: 100,
        dataInicio: null,
        dataPrevisaoTermino: null,
      });
    });

    for (const chave of CHAVES_DE_LISTA) expect(invalidada(chave)).toBe(true);
    for (const chave of CHAVES_DA_OBRA) expect(invalidada(chave)).toBe(false);
    expect(invalidada(CHAVE_OUTRA_OBRA)).toBe(false);
  });
});

const CINQUENTA_E_CINCO: Obra[] = Array.from({ length: 55 }, (_, i) =>
  obra({
    id: `70000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
    nome: `Obra ${String(i).padStart(2, '0')}`,
    valorContratado: 100000 + i,
  }),
);

describe('Obras admin - o hub depois de salvar', () => {
  it('criar estando na página 2: volta à página 1 e a obra nova aparece no topo, com o total atualizado', async () => {
    const api = obrasApi(CINQUENTA_E_CINCO);
    server.use(...api.handlers);
    const u = user();
    renderApp('/admin', 'Admin');

    await screen.findByRole('heading', { name: 'Obra 00' });
    await u.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: 'Obra 50' });
    expect(screen.getByRole('navigation', { name: 'Paginação das obras' })).toHaveTextContent('Página 2 de 2');

    await u.click(screen.getByRole('button', { name: 'Nova obra' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova obra' });
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await screen.findByRole('heading', { name: 'Casa Nova' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Paginação das obras' });
    await waitFor(() => expect(nav).toHaveTextContent('Página 1 de 2'));
    expect(nav).toHaveTextContent('56 obras');
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titulos[0]).toBe('Casa Nova');
    expect(api.posts).toHaveLength(1);
  });

  it('editar estando na página 2: continua na página 2 e mostra o dado novo', async () => {
    const api = obrasApi(CINQUENTA_E_CINCO);
    server.use(...api.handlers);
    const u = user();
    renderApp('/admin', 'Admin');

    await screen.findByRole('heading', { name: 'Obra 00' });
    await u.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: 'Obra 52' });

    await u.click(screen.getByRole('button', { name: 'Editar Obra 52' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar obra' });
    preencher(dialog, 'Nome', 'Obra 52 Renomeada');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await screen.findByRole('heading', { name: 'Obra 52 Renomeada' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Paginação das obras' })).toHaveTextContent('Página 2 de 2');
    expect(api.puts).toHaveLength(1);
    expect(api.puts[0]?.id).toBe(CINQUENTA_E_CINCO[52]?.id);
  });

  it('editar refaz a lista no servidor (nova consulta a GET /obras) e mostra o valor novo no card', async () => {
    const api = obrasApi([AURORA]);
    server.use(...api.handlers);
    const u = user();
    renderApp('/admin', 'Admin');

    await screen.findByRole('heading', { name: 'Residencial Aurora' });
    const antes = api.gets;
    await u.click(screen.getByRole('button', { name: 'Editar Residencial Aurora' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar obra' });
    preencher(dialog, 'Valor contratado (R$)', '2.000.000,00');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    expect(await screen.findByText(/2\.000\.000,00/)).toBeInTheDocument();
    expect(screen.queryByText(/1\.500\.000,00/)).not.toBeInTheDocument();
  });

  it('o PUT que falha (404, obra removida por outro usuário) também refaz a lista, e o diálogo segue aberto com o erro', async () => {
    const api = obrasApi([AURORA]);
    // O handler de falha vem antes: o MSW usa o primeiro que casa.
    server.use(
      http.put(`${API}/obras/:id`, () => erroJson(404)),
      ...api.handlers,
    );
    const u = user();
    renderApp('/admin', 'Admin');

    await screen.findByRole('heading', { name: 'Residencial Aurora' });
    const antes = api.gets;
    await u.click(screen.getByRole('button', { name: 'Editar Residencial Aurora' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar obra' });
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText(/Obra não encontrada/)).toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
  });
});
