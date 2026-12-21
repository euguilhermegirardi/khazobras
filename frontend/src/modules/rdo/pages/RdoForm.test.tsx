import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { erro500, RDO_QUINTA, RDO_SEXTA, rdoApi, RDOS_TRES, ROTA } from '@/test/rdo';
import { API, server } from '@/test/server';
import { toDateOnly } from '@/utils/dates';

const user = () => userEvent.setup();
const HOJE = toDateOnly(new Date());
const AMANHA = toDateOnly(new Date(Date.now() + 24 * 60 * 60 * 1000));

async function abrir(lista = RDOS_TRES) {
  const api = rdoApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  // Lista vazia não tem tabela: espera o estado vazio.
  if (lista.length === 0) await screen.findByText('Nenhum RDO registrado');
  else await screen.findByRole('table');
  return api;
}

async function abrirNovo(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: 'Novo RDO' }));
  return screen.findByRole('dialog', { name: 'Novo RDO' });
}

const campo = (dialog: HTMLElement, rotulo: string, valor: string) =>
  fireEvent.change(within(dialog).getByLabelText(rotulo), { target: { value: valor } });

/** Preenche só o obrigatório (a data já vem com hoje). */
function preencherBasico(dialog: HTMLElement) {
  campo(dialog, 'Condição de trabalho', 'normal');
  campo(dialog, 'Clima da manhã', 'sol');
  campo(dialog, 'Clima da tarde', 'chuva_forte');
  campo(dialog, 'Serviços executados', '  Alvenaria do bloco B.  ');
}

const registrar = (u: ReturnType<typeof user>, dialog: HTMLElement) =>
  u.click(within(dialog).getByRole('button', { name: 'Registrar RDO' }));

const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('RDO - registrar', () => {
  it('o formulário abre com a data de hoje, selects sem escolha e o limite de data em hoje', async () => {
    await abrir();
    const dialog = await abrirNovo(user());

    const data = within(dialog).getByLabelText('Data');
    expect(data).toHaveValue(HOJE);
    expect(data).toHaveAttribute('max', HOJE);
    expect(within(dialog).getByLabelText('Condição de trabalho')).toHaveValue('');
    expect(within(dialog).getByLabelText('Clima da manhã')).toHaveValue('');
    expect(within(dialog).getByLabelText('Clima da tarde')).toHaveValue('');
    expect(within(dialog).getByText('Total de pessoas:')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Adicionar função' })).toBeEnabled();
  });

  it('só o obrigatório: POST com o corpo completo (vazios como null, textos aparados), 201, fecha, avisa e lista o novo', async () => {
    const api = await abrir([]);
    const u = user();

    const dialog = await abrirNovo(u);
    preencherBasico(dialog);
    await registrar(u, dialog);

    await semDialogo();
    expect(await screen.findByText('RDO registrado.')).toBeInTheDocument();
    expect(api.posts).toEqual([
      {
        data: HOJE,
        climaManha: 'sol',
        climaTarde: 'chuva_forte',
        condicaoTrabalho: 'normal',
        equipe: [],
        servicosExecutados: 'Alvenaria do bloco B.',
        ocorrencias: null,
        observacoes: null,
      },
    ]);
    expect(api.obras).toContain('44444444-4444-4444-4444-444444444444');
    // A lista foi invalidada e relida: o RDO novo aparece.
    await waitFor(() => expect(screen.getByRole('table')).toHaveTextContent('Alvenaria do bloco B.'));
  });

  it('equipe: adiciona e remove linhas, o total acompanha ao vivo e o corpo leva função aparada e quantidade numérica', async () => {
    const api = await abrir([]);
    const u = user();
    const dialog = await abrirNovo(u);
    preencherBasico(dialog);

    await u.click(within(dialog).getByRole('button', { name: 'Adicionar função' }));
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar função' }));
    campo(dialog, 'Função da linha 1', '  Pedreiro ');
    campo(dialog, 'Quantidade da linha 1', '4');
    campo(dialog, 'Função da linha 2', 'Servente');
    campo(dialog, 'Quantidade da linha 2', '2');
    await waitFor(() =>
      expect(within(dialog).getByText('Total de pessoas:').nextElementSibling).toHaveTextContent('6'),
    );

    await u.click(within(dialog).getByRole('button', { name: 'Remover a linha 1 da equipe' }));
    await waitFor(() =>
      expect(within(dialog).getByText('Total de pessoas:').nextElementSibling).toHaveTextContent('2'),
    );
    expect(within(dialog).queryByLabelText('Função da linha 2')).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Função da linha 1')).toHaveValue('Servente');

    await u.click(within(dialog).getByRole('button', { name: 'Adicionar função' }));
    campo(dialog, 'Função da linha 2', 'Eletricista');
    campo(dialog, 'Quantidade da linha 2', '3');
    await registrar(u, dialog);

    await semDialogo();
    expect(api.posts[0]?.equipe).toEqual([
      { funcao: 'Servente', quantidade: 2 },
      { funcao: 'Eletricista', quantidade: 3 },
    ]);
  });

  it('ocorrências e observações opcionais vão no corpo (aparadas); os contadores acompanham a digitação', async () => {
    const api = await abrir([]);
    const u = user();
    const dialog = await abrirNovo(u);
    preencherBasico(dialog);

    expect(within(dialog).getByText('0 de 2000 caracteres')).toBeInTheDocument();
    campo(dialog, 'Ocorrências (opcional)', ' Falta de cimento às 10h. ');
    campo(dialog, 'Observações (opcional)', 'Pedir mais areia.');
    expect(within(dialog).getByText('17 de 2000 caracteres')).toBeInTheDocument();
    expect(within(dialog).getAllByText(/de 4000 caracteres/)).toHaveLength(2);
    await registrar(u, dialog);

    await semDialogo();
    expect(api.posts[0]?.ocorrencias).toBe('Falta de cimento às 10h.');
    expect(api.posts[0]?.observacoes).toBe('Pedir mais areia.');
  });

  it('sem preencher: mostra o erro de cada obrigatório, não envia e mantém o diálogo aberto', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    await registrar(u, dialog);

    expect(await within(dialog).findByText('Informe o clima da manhã.')).toBeInTheDocument();
    expect(within(dialog).getByText('Informe o clima da tarde.')).toBeInTheDocument();
    expect(within(dialog).getByText('Informe a condição de trabalho.')).toBeInTheDocument();
    expect(within(dialog).getByText('Descreva os serviços executados no dia.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Serviços executados')).toHaveAttribute('aria-invalid', 'true');
    expect(api.posts).toHaveLength(0);
    expect(screen.getByRole('dialog', { name: 'Novo RDO' })).toBeInTheDocument();
  });

  it('data futura ou vazia é recusada na tela', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);
    preencherBasico(dialog);

    campo(dialog, 'Data', AMANHA);
    await registrar(u, dialog);
    expect(await within(dialog).findByText('A data não pode ser futura.')).toBeInTheDocument();

    campo(dialog, 'Data', '');
    await registrar(u, dialog);
    expect(await within(dialog).findByText('Informe a data do RDO.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('equipe: função vazia, quantidade inválida e função repetida (sem diferenciar maiúsculas) são recusadas na linha certa', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);
    preencherBasico(dialog);

    for (let i = 0; i < 4; i++) await u.click(within(dialog).getByRole('button', { name: 'Adicionar função' }));
    campo(dialog, 'Função da linha 1', 'Pedreiro');
    campo(dialog, 'Quantidade da linha 1', '4');
    campo(dialog, 'Função da linha 2', '   ');
    campo(dialog, 'Quantidade da linha 2', '0');
    campo(dialog, 'Função da linha 3', 'pedreiro');
    campo(dialog, 'Quantidade da linha 3', '1000');
    campo(dialog, 'Função da linha 4', 'Servente');
    campo(dialog, 'Quantidade da linha 4', 'dois');
    await registrar(u, dialog);

    expect(await within(dialog).findByText('Informe a função.')).toBeInTheDocument();
    expect(within(dialog).getByText('Esta função já está na lista.')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Informe um número inteiro de 1 a 999.')).toHaveLength(3);
    expect(within(dialog).getByLabelText('Função da linha 2')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText('Função da linha 1')).toHaveAttribute('aria-invalid', 'false');
    expect(api.posts).toHaveLength(0);
  });

  it('textos acima do limite: serviços (4000), ocorrências (4000) e observações (2000)', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);
    preencherBasico(dialog);

    campo(dialog, 'Serviços executados', 'a'.repeat(4001));
    campo(dialog, 'Ocorrências (opcional)', 'b'.repeat(4001));
    campo(dialog, 'Observações (opcional)', 'c'.repeat(2001));
    await registrar(u, dialog);

    expect(await within(dialog).findByText('Os serviços aceitam no máximo 4000 caracteres.')).toBeInTheDocument();
    expect(within(dialog).getByText('As ocorrências aceitam no máximo 4000 caracteres.')).toBeInTheDocument();
    expect(within(dialog).getByText('As observações aceitam no máximo 2000 caracteres.')).toBeInTheDocument();
    expect(within(dialog).getByText('2001 de 2000 caracteres')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
  });

  it('o botão "Adicionar função" trava em 30 funções, com aviso do limite', async () => {
    await abrir();
    const u = user();
    const dialog = await abrirNovo(u);

    const adicionar = within(dialog).getByRole('button', { name: 'Adicionar função' });
    for (let i = 0; i < 30; i++) fireEvent.click(adicionar);

    await waitFor(() => expect(adicionar).toBeDisabled());
    expect(within(dialog).getByLabelText('Função da linha 30')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Função da linha 31')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Limite de 30 funções atingido.')).toBeInTheDocument();
  });

  it('409 (já existe RDO nesta data): a mensagem aparece no campo Data, o diálogo continua aberto e nada vira "sucesso"', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirNovo(u);
    preencherBasico(dialog);
    campo(dialog, 'Data', RDO_SEXTA.data);
    await registrar(u, dialog);

    const erro = await within(dialog).findByText('Ja existe um RDO desta obra nesta data.');
    expect(within(dialog).getByLabelText('Data')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText('Data')).toHaveAccessibleDescription(erro.textContent ?? '');
    expect(api.posts).toHaveLength(1);
    expect(screen.queryByText('RDO registrado.')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Novo RDO' })).toBeInTheDocument();
  });

  it('400 do servidor: o erro de Equipe[i].Funcao vai para a linha certa, os de campo para o campo e o resto para um alerta', async () => {
    const api = await abrir();
    server.use(
      http.post(`${API}/obras/:obraId/rdo`, () =>
        HttpResponse.json(
          {
            errors: {
              'Equipe[1].Funcao': ['A função aceita no máximo 80 caracteres.'],
              'Equipe[0].Quantidade': ['A quantidade deve ser de 1 a 999.'],
              ServicosExecutados: ['Servidor: serviços inválidos.'],
              Equipe: ['Servidor: equipe inválida.'],
            },
          },
          { status: 400 },
        ),
      ),
    );
    const u = user();
    const dialog = await abrirNovo(u);
    preencherBasico(dialog);
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar função' }));
    await u.click(within(dialog).getByRole('button', { name: 'Adicionar função' }));
    campo(dialog, 'Função da linha 1', 'Pedreiro');
    campo(dialog, 'Quantidade da linha 1', '4');
    campo(dialog, 'Função da linha 2', 'Servente');
    campo(dialog, 'Quantidade da linha 2', '2');
    await registrar(u, dialog);

    expect(await within(dialog).findByText('A função aceita no máximo 80 caracteres.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Função da linha 2')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText('Função da linha 1')).toHaveAttribute('aria-invalid', 'false');
    expect(within(dialog).getByLabelText('Quantidade da linha 1')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByText('A quantidade deve ser de 1 a 999.')).toBeInTheDocument();
    expect(within(dialog).getByText('Servidor: serviços inválidos.')).toBeInTheDocument();
    expect(within(dialog).getByText('Servidor: equipe inválida.')).toBeInTheDocument();
    expect(api.posts).toHaveLength(0);
    expect(screen.queryByText('RDO registrado.')).not.toBeInTheDocument();
  });

  it('erro 500: alerta com o código de suporte, diálogo aberto e valores preservados', async () => {
    await abrir();
    server.use(http.post(`${API}/obras/:obraId/rdo`, () => erro500()));
    const u = user();
    const dialog = await abrirNovo(u);
    preencherBasico(dialog);
    await registrar(u, dialog);

    expect(await within(dialog).findByText('Código para o suporte: req-rdo-500')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Serviços executados')).toHaveValue('  Alvenaria do bloco B.  ');
    expect(screen.queryByText('RDO registrado.')).not.toBeInTheDocument();
  });
});

describe('RDO - editar', () => {
  async function abrirEdicao(u: ReturnType<typeof user>, data: string) {
    await u.click(screen.getByRole('button', { name: `Editar RDO de ${data}` }));
    return screen.findByRole('dialog', { name: 'Editar RDO' });
  }

  it('busca o detalhe, abre preenchido (inclusive a equipe e o total) e o PUT leva o corpo completo com o id', async () => {
    const api = await abrir();
    const u = user();

    const dialog = await abrirEdicao(u, '18/12/2026');
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Serviços executados')).toHaveValue(RDO_SEXTA.servicosExecutados),
    );
    expect(api.detalhes).toEqual([RDO_SEXTA.id]);
    expect(within(dialog).getByLabelText('Data')).toHaveValue('2026-12-18');
    expect(within(dialog).getByLabelText('Condição de trabalho')).toHaveValue('parcial');
    expect(within(dialog).getByLabelText('Clima da manhã')).toHaveValue('sol');
    expect(within(dialog).getByLabelText('Clima da tarde')).toHaveValue('chuva_forte');
    expect(within(dialog).getByLabelText('Função da linha 1')).toHaveValue('Pedreiro');
    expect(within(dialog).getByLabelText('Quantidade da linha 2')).toHaveValue('2');
    expect(within(dialog).getByText('Total de pessoas:').nextElementSibling).toHaveTextContent('6');
    expect(within(dialog).getByLabelText('Ocorrências (opcional)')).toHaveValue(RDO_SEXTA.ocorrencias);
    expect(within(dialog).getByLabelText('Observações (opcional)')).toHaveValue('');

    campo(dialog, 'Serviços executados', 'Concretagem concluída.');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await semDialogo();
    expect(await screen.findByText('RDO atualizado.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        id: RDO_SEXTA.id,
        body: {
          data: '2026-12-18',
          climaManha: 'sol',
          climaTarde: 'chuva_forte',
          condicaoTrabalho: 'parcial',
          equipe: [
            { funcao: 'Pedreiro', quantidade: 4 },
            { funcao: 'Servente', quantidade: 2 },
          ],
          servicosExecutados: 'Concretagem concluída.',
          ocorrencias: 'Chuva forte às 15h; serviço externo parado.',
          observacoes: null,
        },
      },
    ]);
    await waitFor(() => expect(screen.getByRole('table')).toHaveTextContent('Concretagem concluída.'));
  });

  it('limpar ocorrências e equipe no formulário manda null e lista vazia (o PUT substitui tudo)', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirEdicao(u, '18/12/2026');
    await waitFor(() => expect(within(dialog).getByLabelText('Função da linha 1')).toBeInTheDocument());

    campo(dialog, 'Ocorrências (opcional)', '   ');
    await u.click(within(dialog).getByRole('button', { name: 'Remover a linha 2 da equipe' }));
    await u.click(within(dialog).getByRole('button', { name: 'Remover a linha 1 da equipe' }));
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await semDialogo();
    expect(api.puts[0]?.body.ocorrencias).toBeNull();
    expect(api.puts[0]?.body.equipe).toEqual([]);
  });

  it('mudar a data para a de outro RDO: 409 no campo Data', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirEdicao(u, '18/12/2026');
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Serviços executados')).toHaveValue(RDO_SEXTA.servicosExecutados),
    );

    campo(dialog, 'Data', RDO_QUINTA.data);
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText('Ja existe um RDO desta obra nesta data.')).toBeInTheDocument();
    expect(api.puts).toHaveLength(1);
    expect(screen.queryByText('RDO atualizado.')).not.toBeInTheDocument();
  });

  it('RDO removido por outra pessoa durante a edição: o PUT dá 404 e o diálogo avisa sem fechar', async () => {
    const api = await abrir();
    const u = user();
    const dialog = await abrirEdicao(u, '18/12/2026');
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Serviços executados')).toHaveValue(RDO_SEXTA.servicosExecutados),
    );
    api.definir([]);

    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText(/RDO não encontrado: ele pode ter sido removido/)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Editar RDO' })).toBeInTheDocument();
  });

  it('falha ao carregar o detalhe: mostra o erro com "Tentar novamente" e não monta o formulário', async () => {
    await abrir();
    let falhar = true;
    server.use(
      http.get(`${API}/obras/:obraId/rdo/:id`, () => (falhar ? erro500('req-detalhe') : HttpResponse.json(RDO_SEXTA))),
    );
    const u = user();
    await u.click(screen.getByRole('button', { name: 'Editar RDO de 18/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar RDO' });

    expect(await within(dialog).findByText('Código para o suporte: req-detalhe')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Serviços executados')).not.toBeInTheDocument();

    falhar = false;
    await u.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(within(dialog).getByLabelText('Serviços executados')).toBeInTheDocument());
  });

  it('reabrir a edição depois de salvar traz os dados novos (nada de cópia velha do detalhe)', async () => {
    const api = await abrir();
    const u = user();
    let dialog = await abrirEdicao(u, '17/12/2026');
    await waitFor(() => expect(within(dialog).getByLabelText('Serviços executados')).toBeInTheDocument());
    campo(dialog, 'Serviços executados', 'Texto novo.');
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await semDialogo();
    await screen.findByText('RDO atualizado.');

    dialog = await abrirEdicao(u, '17/12/2026');
    await waitFor(() => expect(within(dialog).getByLabelText('Serviços executados')).toHaveValue('Texto novo.'));
    expect(api.detalhes).toHaveLength(2);
  });
});
