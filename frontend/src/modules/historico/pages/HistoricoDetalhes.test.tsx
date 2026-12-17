import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { RegistroAuditoria } from '@/interfaces/auditoria';
import { auditoriaApi, DE_REMOVIDO, DO_SISTEMA, registro, ROTA, dataLocal } from '@/test/auditoria';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

const abrirCom = async (registros: RegistroAuditoria[]) => {
  const api = auditoriaApi(registros);
  server.use(...api.handlers);
  renderApp(ROTA, 'Master');
  await screen.findByRole('table');
  return api;
};

/** Abre o diálogo do primeiro registro e devolve o gatilho e o diálogo. */
const abrirDetalhes = async (indice = 0) => {
  const gatilho = screen.getAllByRole('button', { name: /^Ver detalhes: / })[indice]!;
  await userEvent.click(gatilho);
  const dialogo = await screen.findByRole('dialog', { name: 'Detalhes do registro' });
  return { gatilho, dialogo };
};

const aninhado = (niveis: number, folha: string): Record<string, unknown> => {
  let atual: Record<string, unknown> = { fim: folha };
  for (let i = 1; i < niveis; i += 1) atual = { filho: atual };
  return atual;
};

describe('Histórico - diálogo "Ver detalhes"', () => {
  it('mostra quem, ação, entidade (rótulo + código cru), ids e a data', async () => {
    const r = registro({
      id: 'c0000000-0000-0000-0000-0000000000aa',
      entidadeId: 'b0000000-0000-0000-0000-0000000000bb',
      acao: 'pagamento_registrado',
      entidade: 'pagamento',
    });
    await abrirCom([r]);
    const { dialogo } = await abrirDetalhes();
    const d = within(dialogo);

    expect(d.getByText('Maria Souza')).toBeInTheDocument();
    expect(d.getByText('maria.souza@example.com')).toBeInTheDocument();
    expect(d.getByText('Pagamento registrado')).toBeInTheDocument();
    expect(d.getByText('pagamento_registrado')).toBeInTheDocument();
    expect(d.getByText('Pagamento')).toBeInTheDocument();
    expect(d.getByText('pagamento')).toBeInTheDocument();
    expect(d.getByText('b0000000-0000-0000-0000-0000000000bb')).toBeInTheDocument();
    expect(d.getByText('c0000000-0000-0000-0000-0000000000aa')).toBeInTheDocument();
    expect(dialogo).toHaveTextContent(dataLocal(r.createdAt));
  });

  it('entidadeId nulo aparece como "—"; autor Sistema e Usuário removido', async () => {
    await abrirCom([DO_SISTEMA, DE_REMOVIDO]);

    const a = await abrirDetalhes(0);
    expect(within(a.dialogo).getByText('Sistema')).toBeInTheDocument();
    expect(within(a.dialogo).getByText('ID da entidade').nextElementSibling).toHaveTextContent('—');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const b = await abrirDetalhes(1);
    expect(within(b.dialogo).getByText('Usuário removido')).toBeInTheDocument();
  });

  it('ação e entidade desconhecidas: só o código cru, sem repetir', async () => {
    await abrirCom([registro({ acao: 'backup_executado', entidade: 'rotina_desconhecida' })]);
    const { dialogo } = await abrirDetalhes();

    expect(within(dialogo).getAllByText('backup_executado')).toHaveLength(1);
    expect(within(dialogo).getAllByText('rotina_desconhecida')).toHaveLength(1);
  });

  it.each([
    ['null', null],
    ['objeto vazio', {}],
    ['array vazio', []],
  ])('detalhes %s: "Sem detalhes registrados."', async (_nome, detalhes) => {
    await abrirCom([registro({ detalhes })]);
    const { dialogo } = await abrirDetalhes();

    expect(within(dialogo).getByText('Sem detalhes registrados.')).toBeInTheDocument();
  });

  it('detalhes simples: chaves conhecidas em português e valores formatados', async () => {
    await abrirCom([
      registro({
        acao: 'pagamento_registrado',
        entidade: 'pagamento',
        detalhes: {
          obraId: 'd0000000-0000-0000-0000-000000000001',
          valor: 2500.5,
          referenteMedicaoId: null,
          lote: false,
        },
      }),
    ]);
    const { dialogo } = await abrirDetalhes();
    const d = within(dialogo);

    expect(d.getByText('Obra').nextElementSibling).toHaveTextContent('d0000000-0000-0000-0000-000000000001');
    expect(d.getByText('Valor').nextElementSibling?.textContent?.replace(/\s/g, ' ')).toBe('R$ 2.500,50');
    expect(d.getByText('Medição referente').nextElementSibling).toHaveTextContent('—');
    expect(d.getByText('Lote').nextElementSibling).toHaveTextContent('Não');
  });

  it('valorContratado também em R$; outro número fica como número', async () => {
    await abrirCom([registro({ detalhes: { numero: 3, valorContratado: 150000.5 } })]);
    const { dialogo } = await abrirDetalhes();
    const d = within(dialogo);

    expect(d.getByText('Valor contratado').nextElementSibling?.textContent?.replace(/\s/g, ' ')).toBe('R$ 150.000,50');
    expect(d.getByText('Número').nextElementSibling).toHaveTextContent(/^3$/);
  });

  it('"***" aparece como selo "Oculto" e o texto "***" nunca é exibido', async () => {
    await abrirCom([
      registro({
        acao: 'usuario_criado',
        entidade: 'user',
        detalhes: { role: 'Client', email: '***', senhaInicial: '***' },
      }),
    ]);
    const { dialogo } = await abrirDetalhes();

    expect(within(dialogo).getAllByText('Oculto')).toHaveLength(2);
    expect(dialogo.textContent).not.toContain('***');
    expect(within(dialogo).getByText('Perfil').nextElementSibling).toHaveTextContent('Cliente');
  });

  it('"***" dentro de lista e de objeto aninhado também fica oculto', async () => {
    await abrirCom([registro({ detalhes: { campos: ['ok', '***'], grupo: { token: '***', visivel: 'sim' } } })]);
    const { dialogo } = await abrirDetalhes();

    expect(within(dialogo).getAllByText('Oculto')).toHaveLength(2);
    expect(dialogo.textContent).not.toContain('***');
    expect(within(dialogo).getByText('sim')).toBeInTheDocument();
  });

  it('objeto aninhado e lista aparecem com rótulo e itens', async () => {
    await abrirCom([
      registro({ detalhes: { campos: ['valor', 'descricao', 'data'], grupo: { interno: { profundo: 'x' } } } }),
    ]);
    const { dialogo } = await abrirDetalhes();
    const d = within(dialogo);

    expect(d.getByText('Campos alterados')).toBeInTheDocument();
    expect(d.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['valor', 'descricao', 'data']);
    expect(d.getByText('grupo')).toBeInTheDocument();
    expect(d.getByText('interno')).toBeInTheDocument();
    expect(d.getByText('x')).toBeInTheDocument();
  });

  it('raiz array: itens numerados', async () => {
    await abrirCom([registro({ detalhes: ['a', { b: 'c' }] })]);
    const { dialogo } = await abrirDetalhes();

    expect(within(dialogo).getByText('Item 1')).toBeInTheDocument();
    expect(within(dialogo).getByText('Item 2')).toBeInTheDocument();
    expect(within(dialogo).getByText('c')).toBeInTheDocument();
  });

  it('profundidade 6 aparece; além disso "Conteúdo omitido" e o conteúdo fundo não vai ao DOM', async () => {
    await abrirCom([registro({ detalhes: aninhado(9, 'SEGREDO_FUNDO') })]);
    const { dialogo } = await abrirDetalhes();

    expect(within(dialogo).getAllByText('Conteúdo omitido (muito aninhado)')).toHaveLength(1);
    expect(dialogo.textContent).not.toContain('SEGREDO_FUNDO');
  });

  it('exatamente 6 níveis cabem inteiros, sem "Conteúdo omitido"', async () => {
    await abrirCom([registro({ detalhes: aninhado(6, 'FOLHA_NIVEL_6') })]);
    const { dialogo } = await abrirDetalhes();

    expect(dialogo.textContent).toContain('FOLHA_NIVEL_6');
    expect(dialogo.textContent).not.toContain('Conteúdo omitido');
  });

  it('texto com tags aparece como texto e não cria elementos', async () => {
    await abrirCom([
      registro({ detalhes: { numero: '<script>alert(1)</script>', tipo: '<img src=x onerror=alert(1)>' } }),
    ]);
    const { dialogo } = await abrirDetalhes();

    expect(within(dialogo).getByText('<script>alert(1)</script>')).toBeInTheDocument();
    expect(within(dialogo).getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(dialogo.querySelector('script')).toBeNull();
    expect(dialogo.querySelector('img')).toBeNull();
  });

  it('chave "constructor" e "__proto__" aparecem como chave comum, sem erro', async () => {
    const detalhes = JSON.parse('{"constructor":"valor-c","__proto__":"valor-p","toString":"valor-t"}') as unknown;
    await abrirCom([registro({ detalhes })]);
    const { dialogo } = await abrirDetalhes();

    expect(within(dialogo).getByText('constructor').nextElementSibling).toHaveTextContent('valor-c');
    expect(within(dialogo).getByText('__proto__').nextElementSibling).toHaveTextContent('valor-p');
    expect(within(dialogo).getByText('toString').nextElementSibling).toHaveTextContent('valor-t');
    expect(dialogo.textContent).not.toMatch(/\[object|function/);
  });

  it('o diálogo é somente leitura: sem campo, sem botão de salvar/editar e nenhuma escrita', async () => {
    const api = await abrirCom([registro()]);
    const { dialogo } = await abrirDetalhes();

    expect(within(dialogo).queryByRole('textbox')).not.toBeInTheDocument();
    expect(
      within(dialogo).queryByRole('button', { name: /salvar|editar|excluir|remover|criar/i }),
    ).not.toBeInTheDocument();
    expect(api.escritas).toEqual([]);
  });
});

describe('Histórico - foco ao fechar o diálogo', () => {
  it('Esc devolve o foco ao botão "Ver detalhes" que abriu', async () => {
    await abrirCom([registro(), DO_SISTEMA]);
    const { gatilho } = await abrirDetalhes(1);

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(gatilho).toHaveFocus());
  });

  it.each([0, 1])('o botão "Fechar" (%s) devolve o foco ao gatilho', async (qual) => {
    await abrirCom([registro()]);
    const { gatilho } = await abrirDetalhes();

    const fechar = screen.getAllByRole('button', { name: 'Fechar' });
    expect(fechar).toHaveLength(2);
    await userEvent.click(fechar[qual]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(gatilho).toHaveFocus());
  });

  it('clique fora do diálogo fecha e devolve o foco', async () => {
    await abrirCom([registro()]);
    const { gatilho } = await abrirDetalhes();

    // O overlay é a área fora do diálogo; o body fica com pointer-events: none enquanto o Radix o mantém aberto.
    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    expect(overlay).not.toBeNull();
    await userEvent.setup({ pointerEventsCheck: 0 }).click(overlay!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(gatilho).toHaveFocus());
  });

  it('dá para abrir de novo outro registro depois de fechar', async () => {
    await abrirCom([registro(), DO_SISTEMA]);
    await abrirDetalhes(0);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const { dialogo } = await abrirDetalhes(1);
    expect(within(dialogo).getByText('Sistema')).toBeInTheDocument();
    expect(within(dialogo).getByText('Primeira gravação').nextElementSibling).toHaveTextContent('Sim');
  });
});
