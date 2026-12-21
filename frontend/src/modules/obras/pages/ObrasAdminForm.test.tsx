import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Obra, ObraRequest } from '@/interfaces/obra';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { AURORA, erro400, erro500, erroJson, HORIZONTE, ID_OBRA_2, obra, obrasApi } from '@/test/obrasAdmin';

const user = () => userEvent.setup();

async function abrir(lista: Obra[] = [AURORA, HORIZONTE], role: 'Admin' | 'Master' = 'Admin') {
  const api = obrasApi(lista);
  server.use(...api.handlers);
  renderApp('/admin', role);
  await screen.findByRole('heading', { name: lista[0]?.nome ?? 'Meus projetos' });
  return api;
}

const preencher = (dialog: HTMLElement, rotulo: string, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

async function abrirNova(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: 'Nova obra' }));
  return screen.findByRole('dialog', { name: 'Nova obra' });
}

async function abrirEdicao(u: ReturnType<typeof user>, nome = 'Residencial Aurora') {
  await u.click(screen.getByRole('button', { name: `Editar ${nome}` }));
  return screen.findByRole('dialog', { name: 'Editar obra' });
}

const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

/** Segura a resposta até `liberar()`: nada de timers (react-testing.md). */
function porta() {
  let liberar: () => void = () => undefined;
  const aberta = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  return { aberta, liberar };
}

describe('Obras admin - criar: corpo exato do POST', () => {
  it.each(['Admin', 'Master'] as const)(
    '%s cria com todos os campos: datas yyyy-MM-dd, sem status, valor numérico',
    async (role) => {
      const api = await abrir([AURORA, HORIZONTE], role);
      const u = user();

      const dialog = await abrirNova(u);
      preencher(dialog, 'Nome', 'Casa Nova');
      preencher(dialog, 'Endereço', 'Rua B, 20');
      preencher(dialog, 'Cliente (nome do contratante)', 'Maria Souza');
      preencher(dialog, 'Valor contratado (R$)', '1.500.000,00');
      preencher(dialog, 'Início', '2026-05-10');
      preencher(dialog, 'Previsão de término', '2027-01-31');
      await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

      await semDialogo();
      expect(api.posts).toEqual([
        {
          nome: 'Casa Nova',
          endereco: 'Rua B, 20',
          valorContratado: 1500000,
          dataInicio: '2026-05-10',
          dataPrevisaoTermino: '2027-01-31',
          clienteNome: 'Maria Souza',
        },
      ]);
      expect(Object.keys(api.posts[0] as ObraRequest)).not.toContain('status');
      expect(await screen.findByText('Obra criada.')).toBeInTheDocument();
    },
  );

  it.each([
    ['1.500.000,00', 1500000],
    ['1500000,5', 1500000.5],
    ['1500000.50', 1500000.5],
    ['1500000', 1500000],
  ])('valor digitado "%s" chega ao servidor como o número %d', async (texto, esperado) => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', texto);
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.valorContratado).toBe(esperado);
  });
});

describe('Obras admin - criar: validação no cliente (nada vai ao servidor)', () => {
  it.each([
    ['abc', /Informe o valor contratado em reais/],
    ['-10', /Informe o valor contratado em reais/],
    ['0', /maior que zero/],
    ['0,00', /maior que zero/],
    ['1.000.000.000.000,00', /excede o limite/],
    ['10,555', /Informe o valor contratado em reais/],
    ['', /Informe o valor contratado em reais/],
  ])('valor "%s" é recusado, o campo fica inválido e não há POST', async (texto, mensagem) => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', texto);
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText(mensagem)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Valor contratado (R$)')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog', { name: 'Nova obra' })).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it.each([
    ['nome vazio', { Nome: '   ' }, 'Informe o nome da obra.'],
    ['nome com 151 caracteres', { Nome: 'a'.repeat(151) }, 'O nome aceita no máximo 150 caracteres.'],
    ['nome com caractere de controle', { Nome: 'Casa\u0000Nova' }, 'O nome contém caracteres inválidos.'],
    ['endereço com 256 caracteres', { Endereço: 'e'.repeat(256) }, 'O endereço aceita no máximo 255 caracteres.'],
    ['endereço com caractere de controle', { Endereço: 'Rua\u0007' }, 'O endereço contém caracteres inválidos.'],
  ] as const)('%s', async (_caso, campos, mensagem) => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    for (const [rotulo, valor] of Object.entries(campos)) preencher(dialog, rotulo, valor);
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText(mensagem)).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('término anterior ao início: erro no campo do término, nenhum POST; igual ao início passa', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    preencher(dialog, 'Início', '2026-05-10');
    preencher(dialog, 'Previsão de término', '2026-05-09');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(
      await within(dialog).findByText('A previsão de término não pode ser anterior ao início.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Previsão de término')).toHaveAttribute('aria-invalid', 'true');
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Previsão de término', '2026-05-10');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
  });

  it('nome com 150 caracteres e endereço com 255 passam (limite exato)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'n'.repeat(150));
    preencher(dialog, 'Endereço', 'e'.repeat(255));
    preencher(dialog, 'Valor contratado (R$)', '999.999.999.999,99');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.nome).toHaveLength(150);
    expect(api.posts[0]?.endereco).toHaveLength(255);
    expect(api.posts[0]?.valorContratado).toBe(999_999_999_999.99);
  });

  it('o diálogo de criação não oferece "Situação" e não mostra o aviso de redução, mesmo com valor pequeno', async () => {
    await abrir();
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Valor contratado (R$)', '1');

    expect(within(dialog).queryByLabelText('Situação')).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Reduzir o valor contratado/)).not.toBeInTheDocument();
  });
});

describe('Obras admin - erros do servidor ao criar', () => {
  it('400 por campo: cada mensagem no seu campo (chaves PascalCase do ASP.NET), foco no primeiro, diálogo aberto', async () => {
    await abrir();
    server.use(
      http.post(`${API}/obras`, () =>
        erro400({
          Nome: ['O nome é inválido.'],
          Endereco: ['O endereço é inválido.'],
          ValorContratado: ['O valor contratado aceita até 12 dígitos inteiros e 2 casas decimais.'],
          DataInicio: ['Data de início inválida.'],
          DataPrevisaoTermino: ['DataPrevisaoTermino não pode ser anterior a DataInicio.'],
        }),
      ),
    );
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText('O nome é inválido.')).toBeInTheDocument();
    expect(within(dialog).getByText('O endereço é inválido.')).toBeInTheDocument();
    expect(within(dialog).getByText(/aceita até 12 dígitos inteiros/)).toBeInTheDocument();
    expect(within(dialog).getByText('Data de início inválida.')).toBeInTheDocument();
    expect(within(dialog).getByText(/não pode ser anterior a DataInicio/)).toBeInTheDocument();
    for (const rotulo of ['Nome', 'Endereço', 'Valor contratado (R$)', 'Início', 'Previsão de término']) {
      expect(within(dialog).getByLabelText(rotulo)).toHaveAttribute('aria-invalid', 'true');
    }
    await waitFor(() => expect(within(dialog).getByLabelText('Nome')).toHaveFocus());
    expect(screen.getByRole('dialog', { name: 'Nova obra' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Criar obra' })).toBeEnabled();
  });

  it('400 com chave desconhecida vai para o alerta geral do diálogo', async () => {
    await abrir();
    server.use(http.post(`${API}/obras`, () => erro400({ Outro: ['Algo que o formulário não conhece.'] })));
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText('Algo que o formulário não conhece.')).toBeInTheDocument();
  });

  it('corrigir depois do 400 e reenviar cria a obra (os erros do servidor não travam o formulário)', async () => {
    const api = await abrir();
    let chamadas = 0;
    server.use(
      http.post(`${API}/obras`, async ({ request }) => {
        chamadas += 1;
        if (chamadas === 1) return erro400({ Nome: ['O nome já está em uso.'] });
        api.posts.push((await request.json()) as ObraRequest);
        return erroJson(201, { id: 'x' });
      }),
    );
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));
    expect(await within(dialog).findByText('O nome já está em uso.')).toBeInTheDocument();

    preencher(dialog, 'Nome', 'Casa Nova 2');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    await semDialogo();
    expect(api.posts.map((p) => p.nome)).toEqual(['Casa Nova 2']);
  });

  it('403: mensagem de permissão dentro do diálogo, que continua aberto e preenchido', async () => {
    await abrir();
    server.use(http.post(`${API}/obras`, () => erroJson(403)));
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText(/não tem permissão/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Casa Nova');
    expect(screen.getByRole('dialog', { name: 'Nova obra' })).toBeInTheDocument();
  });

  it('500: mostra o requestId dentro do diálogo, sem repetir os dados digitados, e "Tentar novamente" reenvia', async () => {
    const api = await abrir();
    let chamadas = 0;
    server.use(
      http.post(`${API}/obras`, async ({ request }) => {
        chamadas += 1;
        if (chamadas === 1) return erro500('req-criar-1');
        api.posts.push((await request.json()) as ObraRequest);
        return erroJson(201, { id: 'x' });
      }),
    );
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    const alerta = await within(dialog).findByRole('alert');
    expect(alerta).toHaveTextContent('req-criar-1');
    expect(alerta).not.toHaveTextContent('Casa Nova');
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Casa Nova');

    await u.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
    await semDialogo();
    expect(api.posts).toHaveLength(1);
    expect(await screen.findByText('Obra criada.')).toBeInTheDocument();
  });

  it('falha de rede: mensagem clara dentro do diálogo e nada fecha', async () => {
    await abrir();
    server.use(http.post(`${API}/obras`, () => HttpResponse.error()));
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await within(dialog).findByText(/Não foi possível conectar ao servidor/)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Nova obra' })).toBeInTheDocument();
  });

  it('401 (usuário do token não existe mais): a sessão cai e o app vai para o login', async () => {
    await abrir();
    server.use(http.post(`${API}/obras`, () => erroJson(401)));
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
  });
});

describe('Obras admin - salvando', () => {
  it('enquanto o POST não responde: botão "Salvando…" desabilitado, Cancelar desabilitado e um único POST mesmo com envio duplo', async () => {
    await abrir();
    const gate = porta();
    const recebidos: ObraRequest[] = [];
    server.use(
      http.post(`${API}/obras`, async ({ request }) => {
        recebidos.push((await request.json()) as ObraRequest);
        await gate.aberta;
        return erroJson(201, { id: 'x' });
      }),
    );
    const u = user();

    const dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    const form = dialog.querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    const salvando = await within(dialog).findByRole('button', { name: 'Salvando…' });
    expect(salvando).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();

    gate.liberar();
    await semDialogo();
    expect(recebidos).toHaveLength(1);
  });

  it('enquanto o PUT não responde: "Salvando…" desabilitado e um único PUT', async () => {
    await abrir();
    const gate = porta();
    let puts = 0;
    server.use(
      http.put(`${API}/obras/:id`, async () => {
        puts += 1;
        await gate.aberta;
        return erroJson(200, { id: AURORA.id });
      }),
    );
    const u = user();

    const dialog = await abrirEdicao(u);
    const form = dialog.querySelector('form') as HTMLFormElement;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    expect(await within(dialog).findByRole('button', { name: 'Salvando…' })).toBeDisabled();

    gate.liberar();
    await semDialogo();
    expect(puts).toBe(1);
  });
});

describe('Obras admin - editar: corpo exato do PUT', () => {
  it.each([
    ['pausada', 'Pausada'],
    ['concluida', 'Concluída'],
  ] as const)(
    'de "Em andamento" para "%s": PUT com o status em snake_case e a obra aparece como "%s"',
    async (valor, rotulo) => {
      const api = await abrir();
      const u = user();

      const dialog = await abrirEdicao(u);
      await u.selectOptions(within(dialog).getByLabelText('Situação'), valor);
      await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

      await semDialogo();
      expect(api.puts).toHaveLength(1);
      expect(api.puts[0]?.id).toBe(AURORA.id);
      expect(api.puts[0]?.body.status).toBe(valor);
      // "Concluída" também é a situação da outra obra: confere só o card da Aurora.
      const card = screen.getByRole('heading', { name: 'Residencial Aurora' }).closest('li') as HTMLElement;
      expect(await within(card).findByText(rotulo)).toBeInTheDocument();
    },
  );

  it('reabrir uma obra concluída: "Situação" abre em concluida e o PUT leva em_andamento', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, 'Edifício Horizonte');
    expect(within(dialog).getByLabelText('Situação')).toHaveValue('concluida');
    await u.selectOptions(within(dialog).getByLabelText('Situação'), 'em_andamento');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.id).toBe(ID_OBRA_2);
    expect(api.puts[0]?.body.status).toBe('em_andamento');
  });

  it('o select de situação oferece os três estados do backend', async () => {
    await abrir();
    const u = user();

    const dialog = await abrirEdicao(u);
    const valores = Array.from(within(dialog).getByLabelText('Situação').querySelectorAll('option')).map(
      (o) => o.value,
    );
    expect(valores.sort()).toEqual(['concluida', 'em_andamento', 'pausada']);
  });

  it('alterar todos os campos: o PUT substitui nome, endereço, valor e datas (aparados) e limpar um opcional envia null', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u);
    preencher(dialog, 'Nome', '  Aurora Revisada ');
    preencher(dialog, 'Endereço', '');
    preencher(dialog, 'Valor contratado (R$)', '1.600.000,50');
    preencher(dialog, 'Início', '2026-04-01');
    preencher(dialog, 'Previsão de término', '');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({
      nome: 'Aurora Revisada',
      endereco: null,
      valorContratado: 1600000.5,
      dataInicio: '2026-04-01',
      dataPrevisaoTermino: null,
      clienteNome: null,
      status: 'em_andamento',
    });
    expect(await screen.findByRole('heading', { name: 'Aurora Revisada' })).toBeInTheDocument();
    expect(screen.getByText(/1\.600\.000,50/)).toBeInTheDocument();
  });

  it('obra sem endereço nem datas (null da API) abre com campos vazios e salva com null, sem inventar valores', async () => {
    const vazia = obra({ endereco: null, dataInicio: null, dataPrevisaoTermino: null, valorContratado: 1234.5 });
    const api = await abrir([vazia]);
    const u = user();

    const dialog = await abrirEdicao(u);
    expect(within(dialog).getByLabelText('Endereço')).toHaveValue('');
    expect(within(dialog).getByLabelText('Início')).toHaveValue('');
    expect(within(dialog).getByLabelText('Previsão de término')).toHaveValue('');
    expect(within(dialog).getByLabelText('Valor contratado (R$)')).toHaveValue('1234,50');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({
      nome: 'Residencial Aurora',
      endereco: null,
      valorContratado: 1234.5,
      dataInicio: null,
      dataPrevisaoTermino: null,
      clienteNome: null,
      status: 'em_andamento',
    });
  });

  it('as validações valem também na edição (valor zero, término antes do início): nenhum PUT', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u);
    preencher(dialog, 'Valor contratado (R$)', '0');
    preencher(dialog, 'Previsão de término', '2026-01-01');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText('O valor contratado deve ser maior que zero.')).toBeInTheDocument();
    expect(within(dialog).getByText('A previsão de término não pode ser anterior ao início.')).toBeInTheDocument();
    expect(api.puts).toHaveLength(0);
  });
});

describe('Obras admin - aviso de redução do valor contratado', () => {
  const AVISO = /Reduzir o valor contratado muda os percentuais e saldos/;

  it('aparece só quando o novo valor é válido e menor que o atual; some ao igualar ou aumentar; não bloqueia', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u);
    expect(within(dialog).queryByText(AVISO)).not.toBeInTheDocument();

    preencher(dialog, 'Valor contratado (R$)', '1.499.999,99');
    expect(await within(dialog).findByText(AVISO)).toBeInTheDocument();

    preencher(dialog, 'Valor contratado (R$)', '1.500.000,00');
    await waitFor(() => expect(within(dialog).queryByText(AVISO)).not.toBeInTheDocument());

    preencher(dialog, 'Valor contratado (R$)', '1.500.000,01');
    await waitFor(() => expect(within(dialog).queryByText(AVISO)).not.toBeInTheDocument());

    preencher(dialog, 'Valor contratado (R$)', 'abc');
    await waitFor(() => expect(within(dialog).queryByText(AVISO)).not.toBeInTheDocument());

    preencher(dialog, 'Valor contratado (R$)', '0');
    await waitFor(() => expect(within(dialog).queryByText(AVISO)).not.toBeInTheDocument());

    preencher(dialog, 'Valor contratado (R$)', '750000');
    expect(await within(dialog).findByText(AVISO)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body.valorContratado).toBe(750000);
  });

  it('a comparação é com o valor da obra aberta, não com a anterior (outra obra, outro valor)', async () => {
    await abrir();
    const u = user();

    let dialog = await abrirEdicao(u, 'Edifício Horizonte');
    preencher(dialog, 'Valor contratado (R$)', '900000');
    await waitFor(() => expect(within(dialog).queryByText(AVISO)).not.toBeInTheDocument());
    preencher(dialog, 'Valor contratado (R$)', '700000');
    expect(await within(dialog).findByText(AVISO)).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();

    dialog = await abrirEdicao(u, 'Residencial Aurora');
    preencher(dialog, 'Valor contratado (R$)', '900000');
    expect(await within(dialog).findByText(AVISO)).toBeInTheDocument();
  });
});

describe('Obras admin - erros do servidor ao editar', () => {
  it('400 com Status: a mensagem aparece no campo "Situação"', async () => {
    await abrir();
    server.use(
      http.put(`${API}/obras/:id`, () =>
        erro400({ Status: ['O status deve ser em_andamento, concluida ou pausada.'] }),
      ),
    );
    const u = user();

    const dialog = await abrirEdicao(u);
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText(/O status deve ser em_andamento/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Situação')).toHaveAttribute('aria-invalid', 'true');
  });

  it('400 por campo na edição: mensagens nos campos e diálogo aberto', async () => {
    await abrir();
    server.use(
      http.put(`${API}/obras/:id`, () => erro400({ ValorContratado: ['O valor contratado deve ser maior que zero.'] })),
    );
    const u = user();

    const dialog = await abrirEdicao(u);
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText('O valor contratado deve ser maior que zero.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar obra' })).toBeInTheDocument();
  });

  it('403: permissão negada dentro do diálogo, sem fechar', async () => {
    await abrir();
    server.use(http.put(`${API}/obras/:id`, () => erroJson(403)));
    const u = user();

    const dialog = await abrirEdicao(u);
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText(/não tem permissão/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar obra' })).toBeInTheDocument();
  });

  it('404 (obra removida): mensagem clara, diálogo aberto, botão vira "Tentar novamente"', async () => {
    await abrir();
    server.use(http.put(`${API}/obras/:id`, () => erroJson(404)));
    const u = user();

    const dialog = await abrirEdicao(u);
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText(/Obra não encontrada/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Tentar novamente' })).toBeEnabled();
  });

  it('500 com requestId: aparece no diálogo e "Tentar novamente" reenvia o mesmo corpo', async () => {
    await abrir();
    const corpos: unknown[] = [];
    let chamadas = 0;
    server.use(
      http.put(`${API}/obras/:id`, async ({ request }) => {
        chamadas += 1;
        corpos.push(await request.json());
        return chamadas === 1 ? erro500('req-editar-1') : erroJson(200, { id: AURORA.id });
      }),
    );
    const u = user();

    const dialog = await abrirEdicao(u);
    await u.selectOptions(within(dialog).getByLabelText('Situação'), 'pausada');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('req-editar-1');
    await u.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));

    await semDialogo();
    expect(corpos).toHaveLength(2);
    expect(corpos[1]).toEqual(corpos[0]);
    expect(await screen.findByText('Obra atualizada.')).toBeInTheDocument();
  });
});

describe('Obras admin - diálogo: foco, Esc e estado limpo', () => {
  it('Esc e Cancelar devolvem o foco ao "Editar" da mesma obra (e não ao da outra)', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Editar Edifício Horizonte' });

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Editar obra' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    const dialog = await screen.findByRole('dialog', { name: 'Editar obra' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());
    expect(screen.getByRole('button', { name: 'Editar Residencial Aurora' })).not.toHaveFocus();
  });

  it('salvar devolve o foco ao botão que abriu o diálogo ("Nova obra" e "Editar")', async () => {
    await abrir();
    const u = user();

    let dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));
    await semDialogo();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Nova obra' })).toHaveFocus());

    dialog = await abrirEdicao(u);
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await semDialogo();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Editar Residencial Aurora' })).toHaveFocus());
  });

  it('o foco entra no diálogo ao abrir (primeiro campo ou o próprio diálogo), nunca fica na página de trás', async () => {
    await abrir();
    const u = user();

    const dialog = await abrirNova(u);

    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  });

  it('cancelar descarta o que foi digitado: "Nova obra" reabre vazia e "Editar" reabre com os dados do servidor', async () => {
    const api = await abrir();
    const u = user();

    let dialog = await abrirEdicao(u);
    preencher(dialog, 'Nome', 'Nome digitado e descartado');
    preencher(dialog, 'Valor contratado (R$)', '1');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();

    dialog = await abrirNova(u);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('');
    expect(within(dialog).getByLabelText('Valor contratado (R$)')).toHaveValue('');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();

    dialog = await abrirEdicao(u);
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Residencial Aurora');
    expect(within(dialog).getByLabelText('Valor contratado (R$)')).toHaveValue('1500000,00');
    expect(api.puts).toHaveLength(0);
    expect(api.posts).toHaveLength(0);
  });

  it('a confirmação some ao abrir outro diálogo (não fica "Obra criada." velha na tela)', async () => {
    await abrir();
    const u = user();

    let dialog = await abrirNova(u);
    preencher(dialog, 'Nome', 'Casa Nova');
    preencher(dialog, 'Valor contratado (R$)', '100');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));
    expect(await screen.findByText('Obra criada.')).toBeInTheDocument();

    dialog = await abrirEdicao(u);

    expect(screen.queryByText('Obra criada.')).not.toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
  });
});
