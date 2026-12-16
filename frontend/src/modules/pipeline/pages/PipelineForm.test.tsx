import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Oportunidade } from '@/interfaces/pipeline';
import { renderApp } from '@/test/helpers';
import { ANTIGA, CASA, erro400, erro500, erroJson, OPORTUNIDADES, pipelineApi, ROTA, SILVA } from '@/test/pipeline';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir(lista: Oportunidade[] = OPORTUNIDADES) {
  const api = pipelineApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

async function abrirNovo(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: 'Adicionar oportunidade' }));
  return screen.findByRole('dialog', { name: 'Adicionar oportunidade' });
}

async function abrirEdicao(u: ReturnType<typeof user>, nome: string) {
  await u.click(screen.getByRole('button', { name: `Editar ${nome}` }));
  return screen.findByRole('dialog', { name: 'Editar oportunidade' });
}

const preencher = (dialog: HTMLElement, rotulo: string, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

const enviarNovo = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Adicionar oportunidade' }));

const salvar = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

describe('Pipeline - adicionar oportunidade', () => {
  it('o diálogo abre vazio, com a etapa em Lead e as seis etapas na ordem do funil', async () => {
    await abrir();
    const dialog = await abrirNovo(user());

    expect(within(dialog).getByLabelText('Cliente potencial')).toHaveValue('');
    expect(within(dialog).getByLabelText('Valor estimado (R$)')).toHaveValue('');
    expect(within(dialog).getByLabelText('Probabilidade (%)')).toHaveValue('');
    const etapa = within(dialog).getByLabelText('Etapa');
    expect(etapa).toHaveValue('lead');
    expect(
      within(etapa)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Lead', 'Contato', 'Proposta', 'Negociação', 'Ganho', 'Perdido']);
  });

  it('POST com todos os campos (nome aparado, vírgula decimal, etapa em minúsculas), 201, fecha, avisa e lista no topo', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    await u.type(within(dialog).getByLabelText('Cliente potencial'), '  Reforma Souza ');
    await u.selectOptions(within(dialog).getByLabelText('Etapa'), 'negociacao');
    await u.type(within(dialog).getByLabelText('Valor estimado (R$)'), '200000,75');
    await u.type(within(dialog).getByLabelText('Probabilidade (%)'), '62,5');
    await enviarNovo(u, dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Oportunidade adicionada.')).toBeInTheDocument();
    expect(api.posts).toEqual([
      {
        nomeClientePotencial: 'Reforma Souza',
        valorEstimado: 200000.75,
        probabilidade: 62.5,
        etapaFunil: 'negociacao',
      },
    ]);
    expect(api.caminhos).toContain('/pipeline');
    await waitFor(() => {
      const primeira = within(screen.getByRole('table')).getAllByRole('row')[1] as HTMLElement;
      expect(primeira).toHaveTextContent('Reforma Souza');
      expect(within(primeira).getByRole('combobox')).toHaveValue('negociacao');
      expect(primeira).toHaveTextContent(/R\$\s200\.000,75/);
      expect(primeira).toHaveTextContent('62,5%');
    });
  });

  it('valor e probabilidade vazios vão como null; ponto decimal também vale; o corpo não tem campo extra', async () => {
    const api = await abrir();
    const u = user();

    let dialog = await abrirNovo(u);
    preencher(dialog, 'Cliente potencial', 'Só nome');
    await enviarNovo(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    dialog = await abrirNovo(u);
    preencher(dialog, 'Cliente potencial', 'Com ponto');
    preencher(dialog, 'Valor estimado (R$)', '1500.25');
    await enviarNovo(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(2));

    expect(api.posts[0]).toEqual({
      nomeClientePotencial: 'Só nome',
      valorEstimado: null,
      probabilidade: null,
      etapaFunil: 'lead',
    });
    expect(api.posts[1]).toMatchObject({ valorEstimado: 1500.25, probabilidade: null });
    expect(Object.keys(api.posts[0] ?? {}).sort()).toEqual(
      ['etapaFunil', 'nomeClientePotencial', 'probabilidade', 'valorEstimado'].sort(),
    );
  });

  it('valor zero e probabilidade 0 e 100 são aceitos (e enviados como número, não null)', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    preencher(dialog, 'Cliente potencial', 'Zero');
    preencher(dialog, 'Valor estimado (R$)', '0');
    preencher(dialog, 'Probabilidade (%)', '100');
    await enviarNovo(u, dialog);

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]).toMatchObject({ valorEstimado: 0, probabilidade: 100 });
  });

  it('o valor máximo (999.999.999.999,99) é aceito', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirNovo(u);
    preencher(dialog, 'Cliente potencial', 'No limite');
    preencher(dialog, 'Valor estimado (R$)', '999999999999,99');
    await enviarNovo(u, dialog);

    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0]?.valorEstimado).toBe(999999999999.99);
  });
});

describe('Pipeline - validação local (nada é enviado)', () => {
  it('nome obrigatório (vazio ou só espaços), com aria-invalid', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('Informe o nome do cliente potencial.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Cliente potencial')).toHaveAttribute('aria-invalid', 'true');

    preencher(dialog, 'Cliente potencial', '    ');
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('Informe o nome do cliente potencial.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('nome: 150 caracteres passam; 151 são recusados; o campo limita a digitação a 150', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    expect(within(dialog).getByLabelText('Cliente potencial')).toHaveAttribute('maxlength', '150');
    preencher(dialog, 'Cliente potencial', 'a'.repeat(151));
    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('O nome aceita no máximo 150 caracteres.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);

    preencher(dialog, 'Cliente potencial', 'a'.repeat(150));
    await enviarNovo(u, dialog);
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(String(api.posts[0]?.nomeClientePotencial)).toHaveLength(150);
  });

  it('caracteres de controle (tabulação) no nome são recusados', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Cliente potencial', 'Nome\tcom tab');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O nome contém caracteres inválidos.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it.each([
    ['texto', 'abc'],
    ['negativo', '-5'],
    ['negativo com vírgula', '-0,5'],
    ['3 casas (vírgula)', '10,123'],
    ['3 casas (ponto)', '10.123'],
    ['separador de milhar', '1.000.000,00'],
    ['com símbolo', 'R$ 100'],
    ['notação científica', '1e5'],
  ])('valor recusado: %s (%s)', async (_nome, texto) => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Cliente potencial', 'X');
    preencher(dialog, 'Valor estimado (R$)', texto);
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText(/Informe um valor de zero ou mais/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Valor estimado (R$)')).toHaveAttribute('aria-invalid', 'true');
    expect(api.posts).toHaveLength(0);
  });

  it.each(['1000000000000', '999999999999,991', '999999999999,995'])(
    'valor acima do limite (%s) é recusado',
    async (texto) => {
      const api = await abrir();
      const u = user();
      const dialog = await abrirNovo(u);

      preencher(dialog, 'Cliente potencial', 'X');
      preencher(dialog, 'Valor estimado (R$)', texto);
      await enviarNovo(u, dialog);

      expect(await within(dialog).findByText(/limite permitido|Informe um valor de zero ou mais/)).toBeInTheDocument();
      expect(api.posts).toHaveLength(0);
    },
  );

  it('valor logo acima do limite com 2 casas (1.000.000.000.000,00) mostra "excede o limite"', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Cliente potencial', 'X');
    preencher(dialog, 'Valor estimado (R$)', '1000000000000,00');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O valor estimado excede o limite permitido.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it.each([
    ['101', /A probabilidade vai de 0 a 100/],
    ['100,01', /A probabilidade vai de 0 a 100/],
    ['-1', /Informe um número de 0 a 100/],
    ['62,555', /Informe um número de 0 a 100/],
    ['abc', /Informe um número de 0 a 100/],
  ])('probabilidade recusada: %s', async (texto, mensagem) => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Cliente potencial', 'X');
    preencher(dialog, 'Probabilidade (%)', texto);
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText(mensagem)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Probabilidade (%)')).toHaveAttribute('aria-invalid', 'true');
    expect(api.posts).toHaveLength(0);
  });

  it('etapa é obrigatória: um valor fora das seis é recusado no envio', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Cliente potencial', 'X');
    // O select só tem as seis etapas; forçamos um valor que o usuário não conseguiria escolher.
    const etapa = within(dialog).getByLabelText('Etapa') as HTMLSelectElement;
    const opcao = document.createElement('option');
    opcao.value = '';
    opcao.textContent = 'Nenhuma';
    etapa.appendChild(opcao);
    fireEvent.change(etapa, { target: { value: '' } });
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('Escolha a etapa do funil.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('cancelar não envia nada e descarta o que foi digitado', async () => {
    const api = await abrir();
    const u = user();

    let dialog = await abrirNovo(u);
    preencher(dialog, 'Cliente potencial', 'Descartar');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.posts).toHaveLength(0);

    dialog = await abrirNovo(u);
    expect(within(dialog).getByLabelText('Cliente potencial')).toHaveValue('');
  });
});

describe('Pipeline - editar oportunidade', () => {
  it('abre preenchido (vírgula decimal, etapa atual); PUT completo; fecha, avisa e a linha muda', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, SILVA.nomeClientePotencial);
    expect(within(dialog).getByLabelText('Cliente potencial')).toHaveValue('Reforma Silva');
    expect(within(dialog).getByLabelText('Valor estimado (R$)')).toHaveValue('150000,5');
    expect(within(dialog).getByLabelText('Probabilidade (%)')).toHaveValue('60');
    expect(within(dialog).getByLabelText('Etapa')).toHaveValue('proposta');

    preencher(dialog, 'Cliente potencial', 'Reforma Silva Ltda');
    preencher(dialog, 'Valor estimado (R$)', '200000');
    preencher(dialog, 'Probabilidade (%)', '80');
    await u.selectOptions(within(dialog).getByLabelText('Etapa'), 'negociacao');
    await salvar(u, dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Oportunidade atualizada.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        id: SILVA.id,
        body: {
          nomeClientePotencial: 'Reforma Silva Ltda',
          valorEstimado: 200000,
          probabilidade: 80,
          etapaFunil: 'negociacao',
        },
      },
    ]);
    await waitFor(() => {
      const tr = within(screen.getByRole('table')).getByText('Reforma Silva Ltda').closest('tr') as HTMLElement;
      expect(within(tr).getByRole('combobox')).toHaveValue('negociacao');
      expect(tr).toHaveTextContent('80%');
    });
  });

  it('limpar valor e probabilidade manda null (e a linha mostra "—")', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, SILVA.nomeClientePotencial);
    preencher(dialog, 'Valor estimado (R$)', '');
    preencher(dialog, 'Probabilidade (%)', '');
    await salvar(u, dialog);

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({
      nomeClientePotencial: 'Reforma Silva',
      valorEstimado: null,
      probabilidade: null,
      etapaFunil: 'proposta',
    });
    await waitFor(() => {
      const tr = within(screen.getByRole('table')).getByText('Reforma Silva').closest('tr') as HTMLElement;
      expect(within(tr).getAllByRole('cell')[2]).toHaveTextContent(/^—$/);
      expect(within(tr).getAllByRole('cell')[3]).toHaveTextContent(/^—$/);
    });
  });

  it('linha sem valor abre com os campos vazios (null não vira "0")', async () => {
    await abrir();
    const dialog = await abrirEdicao(user(), CASA.nomeClientePotencial);

    expect(within(dialog).getByLabelText('Valor estimado (R$)')).toHaveValue('');
    expect(within(dialog).getByLabelText('Probabilidade (%)')).toHaveValue('');
  });

  it('cancelar não envia nada e descarta o que foi digitado', async () => {
    const api = await abrir();
    const u = user();

    let dialog = await abrirEdicao(u, SILVA.nomeClientePotencial);
    preencher(dialog, 'Cliente potencial', 'Outro nome');
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.puts).toHaveLength(0);

    dialog = await abrirEdicao(u, SILVA.nomeClientePotencial);
    expect(within(dialog).getByLabelText('Cliente potencial')).toHaveValue('Reforma Silva');
  });

  it('etapa desconhecida (dado antigo): o campo abre vazio e é obrigatório escolher; escolher corrige', async () => {
    const api = await abrir([SILVA, ANTIGA]);
    const u = user();

    const dialog = await abrirEdicao(u, ANTIGA.nomeClientePotencial);
    const etapa = within(dialog).getByLabelText('Etapa');
    expect(etapa).toHaveValue('');
    expect(within(etapa).getByRole('option', { name: 'Escolha a etapa' })).toBeInTheDocument();

    await salvar(u, dialog);
    expect(await within(dialog).findByText('Escolha a etapa do funil.')).toBeInTheDocument();
    expect(api.puts).toHaveLength(0);

    await u.selectOptions(etapa, 'contato');
    await salvar(u, dialog);
    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({
      nomeClientePotencial: ANTIGA.nomeClientePotencial,
      valorEstimado: 128000,
      probabilidade: 50,
      etapaFunil: 'contato',
    });
  });
});

describe('Pipeline - erros da API dentro do diálogo', () => {
  it('400 por campo (chaves PascalCase): cada mensagem no seu campo, foco no primeiro, diálogo aberto', async () => {
    const api = await abrir();
    server.use(
      http.post(`${API}/pipeline`, () =>
        erro400({
          NomeClientePotencial: ['O nome é inválido.'],
          ValorEstimado: ['O valor é inválido.'],
          Probabilidade: ['A probabilidade é inválida.'],
          EtapaFunil: ['A etapa é inválida.'],
        }),
      ),
    );
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Cliente potencial', 'Item X');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('O nome é inválido.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Cliente potencial')).toHaveAccessibleDescription(/O nome é inválido\./);
    expect(within(dialog).getByLabelText('Valor estimado (R$)')).toHaveAccessibleDescription(/O valor é inválido\./);
    expect(within(dialog).getByLabelText('Probabilidade (%)')).toHaveAccessibleDescription(
      /A probabilidade é inválida\./,
    );
    expect(within(dialog).getByLabelText('Etapa')).toHaveAccessibleDescription(/A etapa é inválida\./);
    expect(within(dialog).getByLabelText('Cliente potencial')).toHaveFocus();
    expect(screen.getByRole('dialog', { name: 'Adicionar oportunidade' })).toBeInTheDocument();
    expect(screen.queryByText('Oportunidade adicionada.')).not.toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('400 no PUT: mensagem no campo; corrigir e reenviar funciona', async () => {
    await abrir();
    let recusar = true;
    server.use(
      http.put(`${API}/pipeline/:id`, async ({ request }) => {
        if (recusar) return erro400({ NomeClientePotencial: ['O nome é inválido.'] });
        return HttpResponse.json({ ...SILVA, ...((await request.json()) as Partial<Oportunidade>) });
      }),
    );
    const u = user();
    const dialog = await abrirEdicao(u, SILVA.nomeClientePotencial);

    await salvar(u, dialog);
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Cliente potencial')).toHaveAccessibleDescription('O nome é inválido.'),
    );

    recusar = false;
    await salvar(u, dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Oportunidade atualizada.')).toBeInTheDocument();
  });

  it('404 ao editar (removida por outra pessoa): mensagem no diálogo e a lista é recarregada sem ela', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirEdicao(u, CASA.nomeClientePotencial);
    const antes = api.gets;
    api.definir(OPORTUNIDADES.filter((o) => o.id !== CASA.id));

    await salvar(u, dialog);

    expect(
      await within(dialog).findByText(
        'Oportunidade não encontrada: ela pode ter sido removida. Feche e confira a lista.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar oportunidade' })).toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: `Editar ${CASA.nomeClientePotencial}` })).not.toBeInTheDocument(),
    );
  });

  it('500 ao salvar: código do suporte dentro do diálogo, que continua aberto', async () => {
    await abrir();
    server.use(http.put(`${API}/pipeline/:id`, () => erro500('req-pipeline-put')));
    const u = user();
    const dialog = await abrirEdicao(u, SILVA.nomeClientePotencial);

    await salvar(u, dialog);

    expect(await within(dialog).findByText('Código para o suporte: req-pipeline-put')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar oportunidade' })).toBeInTheDocument();
    expect(screen.queryByText('Oportunidade atualizada.')).not.toBeInTheDocument();
  });

  it('500 ao criar: código do suporte no diálogo; reenviar depois do erro funciona', async () => {
    const api = await abrir();
    let falhar = true;
    server.use(
      http.post(`${API}/pipeline`, async ({ request }) => {
        if (falhar) return erro500('req-pipeline-post');
        const body = (await request.json()) as Record<string, unknown>;
        api.posts.push(body);
        return HttpResponse.json({ ...SILVA, id: 'novo' }, { status: 201 });
      }),
    );
    const u = user();
    const dialog = await abrirNovo(u);
    preencher(dialog, 'Cliente potencial', 'X');

    await enviarNovo(u, dialog);
    expect(await within(dialog).findByText('Código para o suporte: req-pipeline-post')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Adicionar oportunidade' })).toBeEnabled();

    falhar = false;
    await enviarNovo(u, dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Oportunidade adicionada.')).toBeInTheDocument();
  });

  it('403 ao criar: aviso de permissão no diálogo', async () => {
    await abrir();
    server.use(http.post(`${API}/pipeline`, () => erroJson(403)));
    const u = user();
    const dialog = await abrirNovo(u);

    preencher(dialog, 'Cliente potencial', 'X');
    await enviarNovo(u, dialog);

    expect(await within(dialog).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Adicionar oportunidade' })).toBeInTheDocument();
  });
});

describe('Pipeline - envio único e foco', () => {
  it('clicar duas vezes em "Adicionar oportunidade" envia um único POST', async () => {
    const api = await abrir();
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.post(`${API}/pipeline`, async ({ request }) => {
        api.posts.push((await request.json()) as Record<string, unknown>);
        await portao;
        return HttpResponse.json({ ...SILVA, id: 'novo' }, { status: 201 });
      }),
    );
    const u = user();
    const dialog = await abrirNovo(u);
    preencher(dialog, 'Cliente potencial', 'Duplo');

    const botao = within(dialog).getByRole('button', { name: 'Adicionar oportunidade' });
    fireEvent.click(botao);
    fireEvent.click(botao);
    await within(dialog).findByRole('button', { name: 'Salvando…' });
    expect(within(dialog).getByRole('button', { name: 'Salvando…' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    liberar();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.posts).toHaveLength(1);
  });

  it('adicionar: Esc, Cancelar e salvar devolvem o foco ao botão "Adicionar oportunidade"', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: 'Adicionar oportunidade' });
    const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Adicionar oportunidade' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Adicionar oportunidade' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Adicionar oportunidade' });
    preencher(dialog, 'Cliente potencial', 'Foco');
    await enviarNovo(u, dialog);
    await semDialogo();
    expect(await screen.findByText('Oportunidade adicionada.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });

  it('editar: Esc, Cancelar e salvar devolvem o foco ao "Editar" da mesma linha', async () => {
    await abrir();
    const u = user();
    const gatilho = () => screen.getByRole('button', { name: `Editar ${SILVA.nomeClientePotencial}` });
    const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await u.click(gatilho());
    await screen.findByRole('dialog', { name: 'Editar oportunidade' });
    await u.keyboard('{Escape}');
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    let dialog = await screen.findByRole('dialog', { name: 'Editar oportunidade' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await semDialogo();
    await waitFor(() => expect(gatilho()).toHaveFocus());

    await u.click(gatilho());
    dialog = await screen.findByRole('dialog', { name: 'Editar oportunidade' });
    await salvar(u, dialog);
    await semDialogo();
    expect(await screen.findByText('Oportunidade atualizada.')).toBeInTheDocument();
    await waitFor(() => expect(gatilho()).toHaveFocus());
  });
});
