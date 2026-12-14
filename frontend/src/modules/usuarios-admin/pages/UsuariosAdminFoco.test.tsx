import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Usuario } from '@/interfaces/usuario';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import {
  CLIENTE,
  detalhe,
  ID_CLIENTE,
  listaApi,
  OBRA_VINCULADA_A,
  obrasApi,
  OBRAS_TRES,
  QUATRO,
  ROTA,
  usuario,
} from '@/test/usuariosAdmin';

const user = () => userEvent.setup();

const NOVO = usuario({
  id: '10000000-0000-0000-0000-0000000000bb',
  name: 'Maria Silva',
  email: 'maria@example.com',
  role: 'Admin',
  createdAt: '2026-10-12T15:00:00Z',
});

/** PATCH /users/{id}/ativo em memória: aplica a mudança e reflete na lista (o refetch traz a linha atualizada). */
function ativoApi(inicial: Usuario[], depois?: (lista: Usuario[], id: string) => Usuario[]) {
  const api = listaApi(inicial);
  let lista = inicial;
  const patch = http.patch(`${API}/users/:id/ativo`, async ({ params, request }) => {
    const body = (await request.json()) as { isActive: boolean };
    lista = depois
      ? depois(lista, String(params.id))
      : lista.map((u) => (u.id === params.id ? { ...u, isActive: body.isActive } : u));
    api.definir(lista);
    return new HttpResponse(null, { status: 204 });
  });
  return [api.handler, patch];
}

const obrasHandlers = () => [
  http.get(`${API}/users/${ID_CLIENTE}`, () => HttpResponse.json(detalhe(CLIENTE, [OBRA_VINCULADA_A]))),
  obrasApi(OBRAS_TRES).handler,
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Gestão de usuários - foco ao fechar os diálogos', () => {
  it('criar com sucesso fecha "Novo usuário" e o foco volta ao botão que abriu', async () => {
    const lista = listaApi(QUATRO);
    server.use(
      lista.handler,
      http.post(`${API}/users`, () => {
        lista.definir([...QUATRO, NOVO]);
        return HttpResponse.json(NOVO, { status: 201 });
      }),
    );
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Novo usuário' }));
    const dialog = await screen.findByRole('dialog', { name: 'Novo usuário' });
    await u.type(within(dialog).getByLabelText('Nome'), 'Maria Silva');
    await u.type(within(dialog).getByLabelText('E-mail'), 'maria@example.com');
    await u.type(within(dialog).getByLabelText('Senha'), 'Segredo123');
    await u.click(within(dialog).getByRole('button', { name: 'Criar usuário' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Usuário criado.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Novo usuário' })).toHaveFocus());
  });

  it('cancelar "Novo usuário" devolve o foco ao botão que abriu', async () => {
    server.use(listaApi(QUATRO).handler);
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Novo usuário' }));
    const dialog = await screen.findByRole('dialog', { name: 'Novo usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Novo usuário' })).toHaveFocus());
  });

  it('confirmar "Desativar" fecha o diálogo e o foco fica no botão da mesma linha, já atualizado', async () => {
    server.use(...ativoApi(QUATRO));
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Alice Admin' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Desativar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Usuário desativado.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reativar Alice Admin' })).toHaveFocus());
  });

  it('confirmar "Reativar" fecha o diálogo e o foco fica no botão da mesma linha, já atualizado', async () => {
    server.use(...ativoApi(QUATRO));
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Reativar Ivo Inativo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reativar usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Reativar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Usuário reativado.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Desativar Ivo Inativo' })).toHaveFocus());
  });

  it('cancelar a confirmação devolve o foco ao botão da linha', async () => {
    server.use(...ativoApi(QUATRO));
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Desativar Ana Cliente' })).toHaveFocus());
  });

  it('fechar o diálogo de obras pelo botão "Fechar" devolve o foco ao botão "Obras" da linha', async () => {
    server.use(listaApi(QUATRO).handler, ...obrasHandlers());
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Obras de Ana Cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Obras de Ana Cliente' });
    await within(dialog).findByRole('list', { name: 'Obras vinculadas' });
    await u.click(within(dialog).getByRole('button', { name: 'Fechar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Obras de Ana Cliente' })).toHaveFocus());
  });

  it('abrir e fechar um diálogo numa linha e depois noutra leva o foco ao botão de cada uma', async () => {
    server.use(...ativoApi(QUATRO));
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Desativar Ana Cliente' })).toHaveFocus());

    await u.click(screen.getByRole('button', { name: 'Desativar Alice Admin' }));
    await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Desativar Alice Admin' })).toHaveFocus());
    expect(screen.getByRole('button', { name: 'Desativar Ana Cliente' })).not.toHaveFocus();
  });

  it('abrir o diálogo de obras depois de uma confirmação em outra linha leva o foco ao botão certo', async () => {
    server.use(...ativoApi(QUATRO), ...obrasHandlers());
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Alice Admin' }));
    await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await u.click(screen.getByRole('button', { name: 'Obras de Ana Cliente' }));
    await screen.findByRole('dialog', { name: 'Obras de Ana Cliente' });
    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Obras de Ana Cliente' })).toHaveFocus());
  });

  it('se o botão de origem sumiu da tela (usuário removido no servidor) o diálogo fecha sem erro e o foco não fica preso', async () => {
    const erros = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const excecoes: unknown[] = [];
    const registrar = (e: ErrorEvent) => excecoes.push(e.error);
    window.addEventListener('error', registrar);
    server.use(...ativoApi(QUATRO, (lista, id) => lista.filter((u) => u.id !== id)));
    renderApp(ROTA, 'Master');
    const u = user();

    await u.click(await screen.findByRole('button', { name: 'Desativar Ana Cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Desativar usuário' });
    await u.click(within(dialog).getByRole('button', { name: 'Desativar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Desativar Ana Cliente' })).not.toBeInTheDocument(),
    );
    // O foco cai num lugar razoável: o body ou outro elemento da página, nunca num nó fora do documento.
    expect(document.activeElement).not.toBeNull();
    expect(document.body.contains(document.activeElement)).toBe(true);
    // A página continua operável pelo teclado.
    await u.tab();
    expect(document.body.contains(document.activeElement)).toBe(true);
    expect(screen.getByRole('button', { name: 'Novo usuário' })).toBeInTheDocument();
    expect(erros).not.toHaveBeenCalled();
    expect(excecoes).toHaveLength(0);
    window.removeEventListener('error', registrar);
  });
});
