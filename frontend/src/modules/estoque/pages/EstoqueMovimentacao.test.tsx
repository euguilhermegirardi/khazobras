import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EstoqueItem } from '@/interfaces/estoque';
import {
  AREIA,
  CIMENTO,
  erro500,
  erroJson,
  estoqueApi,
  HISTORICO_CIMENTO,
  ITENS_TRES,
  movimentacao,
  MSG_LIMITE,
  MSG_SALDO,
  ROTA,
} from '@/test/estoque';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { toDateOnly } from '@/utils/dates';

const user = () => userEvent.setup();

async function abrir(lista: EstoqueItem[] = ITENS_TRES) {
  const api = estoqueApi(lista, { [CIMENTO.id]: HISTORICO_CIMENTO });
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirMov(u: ReturnType<typeof user>, nome = CIMENTO.nome) {
  await u.click(screen.getByRole('button', { name: `Registrar movimentação de ${nome}` }));
  return screen.findByRole('dialog', { name: 'Registrar movimentação' });
}

const preencher = (dialog: HTMLElement, rotulo: string | RegExp, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

const enviar = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Registrar' }));

const QTD = /^Quantidade/;
const saldoDaLinha = (nome: string) => {
  // `hidden`: com o diálogo aberto o resto da página fica aria-hidden, mas o saldo da linha já pode ter mudado.
  const linha = within(screen.getByRole('table', { hidden: true }))
    .getByText(nome)
    .closest('tr') as HTMLElement;
  return within(linha).getAllByRole('cell', { hidden: true })[2];
};

const dia = (deslocamento: number) => {
  const d = new Date();
  d.setDate(d.getDate() + deslocamento);
  return toDateOnly(d);
};

afterEach(() => {
  vi.useRealTimers();
});

describe('Estoque - registrar movimentação', () => {
  it('abre com o saldo atual, tipo Entrada, data de hoje e quantidade vazia', async () => {
    await abrir();
    const dialog = await abrirMov(user());

    expect(dialog).toHaveTextContent('Saldo atual de Cimento CP-II: 120 saco');
    expect(within(dialog).getByLabelText('Tipo')).toHaveValue('entrada');
    expect(within(dialog).getByLabelText('Data')).toHaveValue(toDateOnly(new Date()));
    expect(within(dialog).getByLabelText(QTD)).toHaveValue('');
    expect(within(dialog).getByLabelText('Quantidade (saco)')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('para corrigir, registre a movimentação oposta');
  });

  it('o seletor de tipo oferece Entrada e Saída', async () => {
    await abrir();
    const dialog = await abrirMov(user());

    const opcoes = within(within(dialog).getByLabelText('Tipo')).getAllByRole('option');
    expect(opcoes.map((o) => o.textContent)).toEqual(['Entrada', 'Saída']);
    expect(opcoes.map((o) => (o as HTMLOptionElement).value)).toEqual(['entrada', 'saida']);
  });

  it('entrada: POST em snake_case com número e data yyyy-MM-dd; avisa com o saldo e a lista mostra o novo saldo', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirMov(u);
    await u.type(within(dialog).getByLabelText(QTD), '30,5');
    await enviar(u, dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Entrada registrada. Saldo: 150,5 saco')).toBeInTheDocument();
    expect(api.movimentacoesEnviadas).toEqual([
      { itemId: CIMENTO.id, body: { tipo: 'entrada', quantidade: 30.5, data: toDateOnly(new Date()) } },
    ]);
    await waitFor(() => expect(saldoDaLinha(CIMENTO.nome)).toHaveTextContent(/^150,5$/));
  });

  it('saída: tipo "saida" no corpo, aviso "Saída registrada" e saldo descontado', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirMov(u);
    await u.selectOptions(within(dialog).getByLabelText('Tipo'), 'saida');
    await u.type(within(dialog).getByLabelText(QTD), '20');
    await enviar(u, dialog);

    expect(await screen.findByText('Saída registrada. Saldo: 100 saco')).toBeInTheDocument();
    expect(api.movimentacoesEnviadas[0]?.body.tipo).toBe('saida');
    expect(api.movimentacoesEnviadas[0]?.body.quantidade).toBe(20);
    await waitFor(() => expect(saldoDaLinha(CIMENTO.nome)).toHaveTextContent(/^100$/));
  });

  it('saída igual ao saldo zera o item (saldo nunca negativo)', async () => {
    await abrir();
    const u = user();

    const dialog = await abrirMov(u);
    await u.selectOptions(within(dialog).getByLabelText('Tipo'), 'saida');
    await u.type(within(dialog).getByLabelText(QTD), '120');
    await enviar(u, dialog);

    expect(await screen.findByText('Saída registrada. Saldo: 0 saco')).toBeInTheDocument();
    await waitFor(() => expect(saldoDaLinha(CIMENTO.nome)).toHaveTextContent(/^0$/));
  });

  it('a lista usa o `quantidadeAtual` da resposta, sem esperar a releitura', async () => {
    const api = await abrir();
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    let leituras = 0;
    server.use(
      http.get(`${API}/obras/:obraId/estoque/itens`, async () => {
        leituras += 1;
        if (leituras > 1) await portao;
        return HttpResponse.json(ITENS_TRES);
      }),
      http.post(`${API}/obras/:obraId/estoque/itens/:id/movimentacoes`, () =>
        HttpResponse.json(
          { movimentacao: movimentacao({ tipo: 'Entrada', quantidade: 1 }), quantidadeAtual: 777.25 },
          { status: 201 },
        ),
      ),
    );
    const u = user();
    // Força uma leitura nova para que o contador do handler considere só as seguintes.
    leituras = 1;

    const dialog = await abrirMov(u);
    await u.type(within(dialog).getByLabelText(QTD), '1');
    await enviar(u, dialog);

    // A releitura da lista está retida: o saldo da linha já vem da resposta do POST.
    await waitFor(() => expect(saldoDaLinha(CIMENTO.nome)).toHaveTextContent(/^777,25$/));
    await waitFor(() => expect(leituras).toBeGreaterThan(1));
    liberar();
    expect(await screen.findByText('Entrada registrada. Saldo: 777,25 saco')).toBeInTheDocument();
    expect(api.movimentacoesEnviadas).toHaveLength(0);
  });

  it('o saldo mostrado no diálogo é o mais recente da lista, não o do clique', async () => {
    await abrir();
    const u = user();

    let dialog = await abrirMov(u);
    await u.type(within(dialog).getByLabelText(QTD), '10');
    await enviar(u, dialog);
    await screen.findByText('Entrada registrada. Saldo: 130 saco');
    await waitFor(() => expect(saldoDaLinha(CIMENTO.nome)).toHaveTextContent(/^130$/));

    dialog = await abrirMov(u);
    expect(dialog).toHaveTextContent('Saldo atual de Cimento CP-II: 130 saco');
  });

  it('cancelar não envia nada', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirMov(u);
    await u.type(within(dialog).getByLabelText(QTD), '10');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.movimentacoesEnviadas).toHaveLength(0);
  });
});

describe('Estoque - validação local da movimentação (nada é enviado)', () => {
  it('quantidade obrigatória', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u);

    await enviar(u, dialog);

    expect(await within(dialog).findByText('Informe a quantidade.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(QTD)).toHaveAttribute('aria-invalid', 'true');
    expect(api.movimentacoesEnviadas).toHaveLength(0);
  });

  it.each([
    ['zero', '0'],
    ['zero com casas', '0,00'],
    ['negativo', '-5'],
    ['negativo com vírgula', '-0,50'],
    ['3 casas (vírgula)', '10,123'],
    ['3 casas (ponto)', '10.123'],
    ['texto', 'abc'],
    ['número com letras', '12a'],
    ['notação científica', '1e3'],
    ['acima do limite', '10000000000'],
    ['logo acima do limite', '9999999999,991'],
  ])('quantidade %s (%s) é recusada', async (_nome, valor) => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u);

    preencher(dialog, QTD, valor);
    await enviar(u, dialog);

    await waitFor(() => expect(within(dialog).getByLabelText(QTD)).toHaveAttribute('aria-invalid', 'true'));
    expect(api.movimentacoesEnviadas).toHaveLength(0);
  });

  it('mensagens: zero pede "maior que zero" e o acima do limite cita o limite', async () => {
    await abrir();
    const u = user();
    const dialog = await abrirMov(u);

    preencher(dialog, QTD, '0');
    await enviar(u, dialog);
    expect(await within(dialog).findByText('A quantidade deve ser maior que zero.')).toBeInTheDocument();

    preencher(dialog, QTD, '10000000000');
    await enviar(u, dialog);
    expect(await within(dialog).findByText('A quantidade excede o limite permitido.')).toBeInTheDocument();
  });

  it.each([
    ['vírgula', '25,5', 25.5],
    ['ponto', '25.5', 25.5],
    ['inteiro', '8', 8],
    ['menor valor', '0,01', 0.01],
    ['limite máximo', '9999999999,99', 9999999999.99],
  ])('quantidade com %s (%s) é aceita e vai como número', async (_nome, valor, esperado) => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u, AREIA.nome);

    preencher(dialog, QTD, valor);
    await enviar(u, dialog);

    await waitFor(() => expect(api.movimentacoesEnviadas).toHaveLength(1));
    expect(api.movimentacoesEnviadas[0]?.body.quantidade).toBe(esperado);
  });

  it('data: hoje é aceita; amanhã (futura) e antes de 2000-01-01 são recusadas; 2000-01-01 é aceita', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u);
    preencher(dialog, QTD, '5');

    preencher(dialog, 'Data', dia(1));
    await enviar(u, dialog);
    expect(await within(dialog).findByText('A data não pode ser futura.')).toBeInTheDocument();

    preencher(dialog, 'Data', '1999-12-31');
    await enviar(u, dialog);
    expect(await within(dialog).findByText('A data não pode ser anterior a 01/01/2000.')).toBeInTheDocument();
    expect(api.movimentacoesEnviadas).toHaveLength(0);

    preencher(dialog, 'Data', '2000-01-01');
    await enviar(u, dialog);
    await waitFor(() => expect(api.movimentacoesEnviadas).toHaveLength(1));
    expect(api.movimentacoesEnviadas[0]?.body.data).toBe('2000-01-01');
  });

  it('data vazia é recusada e o campo limita pelo navegador (min 2000-01-01, max hoje)', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u);
    preencher(dialog, QTD, '5');

    expect(within(dialog).getByLabelText('Data')).toHaveAttribute('min', '2000-01-01');
    expect(within(dialog).getByLabelText('Data')).toHaveAttribute('max', toDateOnly(new Date()));
    preencher(dialog, 'Data', '');
    await enviar(u, dialog);

    expect(await within(dialog).findByText('Informe a data da movimentação.')).toBeInTheDocument();
    expect(api.movimentacoesEnviadas).toHaveLength(0);
  });

  it('a data padrão é "hoje" no fuso local (23h30 local ainda é o mesmo dia) e o dia seguinte é futuro', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 23, 30, 0) });
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u);

    expect(within(dialog).getByLabelText('Data')).toHaveValue('2026-12-15');
    preencher(dialog, QTD, '5');
    preencher(dialog, 'Data', '2026-12-16');
    await enviar(u, dialog);
    expect(await within(dialog).findByText('A data não pode ser futura.')).toBeInTheDocument();

    preencher(dialog, 'Data', '2026-12-15');
    await enviar(u, dialog);
    await waitFor(() => expect(api.movimentacoesEnviadas).toHaveLength(1));
    expect(api.movimentacoesEnviadas[0]?.body.data).toBe('2026-12-15');
  });
});

describe('Estoque - erros da API na movimentação', () => {
  it('409 saída maior que o saldo: mensagem da API no campo quantidade, diálogo aberto, nada gravado, saldo igual', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u);

    await u.selectOptions(within(dialog).getByLabelText('Tipo'), 'saida');
    await u.type(within(dialog).getByLabelText(QTD), '120,01');
    await enviar(u, dialog);

    expect(await within(dialog).findByText(MSG_SALDO)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(QTD)).toHaveAccessibleDescription(new RegExp(MSG_SALDO));
    expect(within(dialog).getByLabelText(QTD)).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText(QTD)).toHaveFocus();
    expect(screen.getByRole('dialog', { name: 'Registrar movimentação' })).toBeInTheDocument();
    expect(screen.queryByText(/Saída registrada/)).not.toBeInTheDocument();
    expect(api.movimentacoesEnviadas).toHaveLength(1);
    expect(api.gravadas).toBe(0);
    expect(api.saldo(CIMENTO.id)).toBe(120);
    expect(dialog).toHaveTextContent('Saldo atual de Cimento CP-II: 120 saco');
  });

  it('409 e corrigir: reenviar com quantidade menor funciona no mesmo diálogo', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u);
    await u.selectOptions(within(dialog).getByLabelText('Tipo'), 'saida');
    preencher(dialog, QTD, '500');
    await enviar(u, dialog);
    await within(dialog).findByText(MSG_SALDO);

    preencher(dialog, QTD, '100');
    await enviar(u, dialog);

    expect(await screen.findByText('Saída registrada. Saldo: 20 saco')).toBeInTheDocument();
    expect(api.gravadas).toBe(1);
  });

  it('409 por saldo acima do limite (entrada que estoura): mensagem da API no campo quantidade', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u);

    preencher(dialog, QTD, '9999999999,99');
    await enviar(u, dialog);

    expect(await within(dialog).findByText(MSG_LIMITE)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(QTD)).toHaveAccessibleDescription(new RegExp(MSG_LIMITE));
    expect(api.gravadas).toBe(0);
  });

  it('400 por campo (chaves PascalCase): cada mensagem no seu campo e o diálogo continua aberto', async () => {
    await abrir();
    server.use(
      http.post(`${API}/obras/:obraId/estoque/itens/:id/movimentacoes`, () =>
        erroJson(400, {
          title: 'One or more validation errors occurred.',
          status: 400,
          errors: {
            Tipo: ['Tipo inválido.'],
            Quantidade: ['A quantidade é inválida.'],
            Data: ['A data é inválida.'],
          },
        }),
      ),
    );
    const u = user();
    const dialog = await abrirMov(u);

    preencher(dialog, QTD, '5');
    await enviar(u, dialog);

    expect(await within(dialog).findByText('A quantidade é inválida.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Tipo')).toHaveAccessibleDescription('Tipo inválido.');
    expect(within(dialog).getByLabelText('Data')).toHaveAccessibleDescription('A data é inválida.');
    expect(screen.getByRole('dialog', { name: 'Registrar movimentação' })).toBeInTheDocument();
    expect(screen.queryByText(/Entrada registrada/)).not.toBeInTheDocument();
  });

  it('404 do item (removido por outra pessoa): mensagem no diálogo e a lista é recarregada sem o item', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirMov(u, AREIA.nome);
    const antes = api.gets;
    api.definir([CIMENTO]);
    preencher(dialog, QTD, '5');

    await enviar(u, dialog);

    expect(
      await within(dialog).findByText('Item não encontrado: ele pode ter sido removido. Feche e confira a lista.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: `Registrar movimentação de ${AREIA.nome}` })).not.toBeInTheDocument(),
    );
  });

  it('500: código do suporte no diálogo, que continua aberto; dá para tentar de novo', async () => {
    const api = await abrir();
    let falhar = true;
    server.use(
      http.post(`${API}/obras/:obraId/estoque/itens/:id/movimentacoes`, async ({ request }) => {
        if (falhar) return erro500('req-estoque-mov');
        const corpo = (await request.json()) as { quantidade: number };
        return HttpResponse.json(
          { movimentacao: movimentacao({ quantidade: corpo.quantidade }), quantidadeAtual: 125 },
          { status: 201 },
        );
      }),
    );
    const u = user();
    const dialog = await abrirMov(u);
    preencher(dialog, QTD, '5');

    await enviar(u, dialog);
    expect(await within(dialog).findByText('Código para o suporte: req-estoque-mov')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Registrar' })).toBeEnabled();

    falhar = false;
    await enviar(u, dialog);
    expect(await screen.findByText('Entrada registrada. Saldo: 125 saco')).toBeInTheDocument();
    expect(api.gravadas).toBe(0);
  });

  it('403: aviso de permissão no diálogo', async () => {
    await abrir();
    server.use(http.post(`${API}/obras/:obraId/estoque/itens/:id/movimentacoes`, () => erroJson(403)));
    const u = user();
    const dialog = await abrirMov(u);
    preencher(dialog, QTD, '5');

    await enviar(u, dialog);

    expect(await within(dialog).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
  });
});
