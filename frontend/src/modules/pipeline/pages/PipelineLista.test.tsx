import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Oportunidade } from '@/interfaces/pipeline';
import { renderApp } from '@/test/helpers';
import {
  ANTIGA,
  CASA,
  CLINICA,
  erro500,
  ID_ESPECIAL,
  oportunidade,
  OPORTUNIDADES,
  PADARIA,
  PRADO,
  pipelineApi,
  ROTA,
  SILVA,
} from '@/test/pipeline';
import { API, server } from '@/test/server';

const linha = (tabela: HTMLElement, nome: string) => within(tabela).getByText(nome).closest('tr') as HTMLElement;
const celulas = (tr: HTMLElement) => within(tr).getAllByRole('cell');
const kpi = (rotulo: string) => screen.getByText(rotulo).nextElementSibling as HTMLElement;

async function abrir(lista: Oportunidade[] = OPORTUNIDADES) {
  const api = pipelineApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  if (lista.length > 0) await screen.findByRole('table');
  else await screen.findByText('Nenhuma oportunidade no pipeline');
  return api;
}

describe('Pipeline - quatro estados', () => {
  it('carregando: mostra a espera, esconde "Adicionar oportunidade" e os indicadores ficam em "—"', async () => {
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/pipeline`, async () => {
        await portao;
        return HttpResponse.json(OPORTUNIDADES);
      }),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Carregando oportunidades…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar oportunidade' })).not.toBeInTheDocument();
    expect(kpi('Oportunidades em aberto')).toHaveTextContent('—');
    expect(kpi('Valor em aberto')).toHaveTextContent('—');
    expect(kpi('Ganhas')).toHaveTextContent('—');
    liberar();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar oportunidade' })).toBeInTheDocument();
  });

  it('vazia: instrução e botão de adicionar, sem tabela, sem erro, sem "Limpar busca"; indicadores zerados', async () => {
    await abrir([]);

    expect(screen.getByText(/Cadastre o primeiro cliente potencial/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Adicionar oportunidade' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpar busca' })).not.toBeInTheDocument();
    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^0$/));
    expect(kpi('Valor em aberto')).toHaveTextContent(/^R\$\s0,00$/);
    expect(kpi('Ganhas')).toHaveTextContent(/^0$/);
  });

  it('vazia: o botão do estado vazio abre o diálogo de nova oportunidade', async () => {
    await abrir([]);
    const botoes = screen.getAllByRole('button', { name: 'Adicionar oportunidade' });
    await userEvent.setup().click(botoes[botoes.length - 1] as HTMLElement);

    expect(await screen.findByRole('dialog', { name: 'Adicionar oportunidade' })).toBeInTheDocument();
  });

  it('vazia por busca: mensagem própria e "Limpar busca" zera busca e etapa e restaura a lista', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Etapa'), 'ganho');
    await u.type(screen.getByLabelText('Buscar'), 'zzzz');
    expect(await screen.findByText('Nenhuma oportunidade com esses filtros')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma oportunidade no pipeline')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Buscar')).toHaveValue('zzzz');

    await u.click(screen.getByRole('button', { name: 'Limpar busca' }));

    expect(screen.getByLabelText('Buscar')).toHaveValue('');
    expect(screen.getByLabelText('Etapa')).toHaveValue('todas');
    expect(await screen.findByRole('table')).toBeInTheDocument();
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
  });

  it('erro 500: código do suporte, sem "Adicionar oportunidade"; "Tentar novamente" recarrega', async () => {
    let falhar = true;
    server.use(
      http.get(`${API}/pipeline`, () => (falhar ? erro500('req-pipeline-1') : HttpResponse.json(OPORTUNIDADES))),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Código para o suporte: req-pipeline-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar oportunidade' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    falhar = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar oportunidade' })).toBeInTheDocument();
  });

  it('sucesso: colunas, valor em pt-BR ou "—", probabilidade em %, etapa no seletor, ações com o nome', async () => {
    await abrir([
      SILVA,
      CASA,
      oportunidade({ id: 'x1', nomeClientePotencial: 'Galpão', valorEstimado: 999999999999.99, probabilidade: 62.5 }),
      PRADO,
      PADARIA,
    ]);
    const tabela = screen.getByRole('table');

    for (const coluna of ['Cliente potencial', 'Etapa', 'Valor estimado', 'Probabilidade', 'Ações']) {
      expect(within(tabela).getByRole('columnheader', { name: coluna })).toBeInTheDocument();
    }

    const silva = celulas(linha(tabela, SILVA.nomeClientePotencial));
    expect(silva[2]).toHaveTextContent(/^R\$\s150\.000,50$/);
    expect(silva[2]?.className).toContain('text-right');
    expect(silva[3]).toHaveTextContent(/^60%$/);
    expect(within(silva[1] as HTMLElement).getByRole('combobox')).toHaveValue('proposta');

    const casa = celulas(linha(tabela, CASA.nomeClientePotencial));
    expect(casa[2]).toHaveTextContent(/^—$/);
    expect(casa[3]).toHaveTextContent(/^—$/);
    expect(within(casa[1] as HTMLElement).getByRole('combobox')).toHaveValue('lead');

    const galpao = celulas(linha(tabela, 'Galpão'));
    expect(galpao[2]).toHaveTextContent(/^R\$\s999\.999\.999\.999,99$/);
    expect(galpao[3]).toHaveTextContent(/^62,5%$/);

    const prado = celulas(linha(tabela, PRADO.nomeClientePotencial));
    expect(prado[2]).toHaveTextContent(/^R\$\s0,00$/);
    expect(celulas(linha(tabela, PADARIA.nomeClientePotencial))[3]).toHaveTextContent(/^0%$/);

    for (const o of [SILVA, CASA, PRADO, PADARIA]) {
      expect(screen.getByRole('button', { name: `Editar ${o.nomeClientePotencial}` })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Remover ${o.nomeClientePotencial}` })).toBeInTheDocument();
      expect(screen.getByLabelText(`Etapa de ${o.nomeClientePotencial}`)).toBeInTheDocument();
    }
  });

  it('a lista chega na ordem do servidor (mais recentes primeiro)', async () => {
    await abrir();

    const nomes = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0]?.textContent);
    expect(nomes).toEqual(OPORTUNIDADES.map((o) => o.nomeClientePotencial));
  });

  it('o nome longo fica inteiro no title e a célula trunca', async () => {
    const longo =
      'Condomínio Residencial Parque das Acácias e Associação de Moradores do Entorno para Reforma Completa';
    await abrir([oportunidade({ nomeClientePotencial: longo })]);

    expect(screen.getByTitle(longo).className).toContain('truncate');
  });
});

describe('Pipeline - indicadores', () => {
  it('em aberto = lead/contato/proposta/negociação; valor em aberto soma só elas; ganhas conta o ganho', async () => {
    await abrir();

    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^3$/));
    expect(kpi('Valor em aberto')).toHaveTextContent(/^R\$\s150\.000,50$/);
    expect(kpi('Ganhas')).toHaveTextContent(/^1$/);
    expect(screen.queryByText(/ponderad/i)).not.toBeInTheDocument();
  });

  it('soma em centavos (0,1 + 0,2 = 0,30); sem valor não entra; etapa desconhecida, ganho e perdido não contam', async () => {
    await abrir([
      oportunidade({ id: 'k1', nomeClientePotencial: 'A', valorEstimado: 0.1, etapaFunil: 'Lead' }),
      oportunidade({ id: 'k2', nomeClientePotencial: 'B', valorEstimado: 0.2, etapaFunil: 'Contato' }),
      oportunidade({ id: 'k3', nomeClientePotencial: 'C', valorEstimado: null, etapaFunil: 'Negociacao' }),
      oportunidade({ id: 'k4', nomeClientePotencial: 'D', valorEstimado: 5, etapaFunil: 'Ganho' }),
      oportunidade({ id: 'k5', nomeClientePotencial: 'E', valorEstimado: 7, etapaFunil: 'Perdido' }),
      ANTIGA,
    ]);

    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^3$/));
    expect(kpi('Valor em aberto')).toHaveTextContent(/^R\$\s0,30$/);
    expect(kpi('Ganhas')).toHaveTextContent(/^1$/);
  });

  it('não mudam ao buscar nem ao filtrar por etapa, nem com busca sem resultado', async () => {
    const api = await abrir([...OPORTUNIDADES, ANTIGA]);
    const u = userEvent.setup();
    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^3$/));

    await u.selectOptions(screen.getByLabelText('Etapa'), 'ganho');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?etapa=ganho'));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^3$/);
    expect(kpi('Valor em aberto')).toHaveTextContent(/^R\$\s150\.000,50$/);
    expect(kpi('Ganhas')).toHaveTextContent(/^1$/);

    await u.selectOptions(screen.getByLabelText('Etapa'), 'todas');
    await u.type(screen.getByLabelText('Buscar'), 'zzzz');
    expect(await screen.findByText('Nenhuma oportunidade com esses filtros')).toBeInTheDocument();
    expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^3$/);
    expect(kpi('Ganhas')).toHaveTextContent(/^1$/);
  });

  it('a lista sem filtro e os indicadores compartilham uma só requisição inicial', async () => {
    const api = await abrir();

    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^3$/));
    expect(api.consultas).toEqual(['']);
  });
});

describe('Pipeline - busca, filtro de etapa e codificação', () => {
  it('debounce: digitar rápido manda uma só consulta com o texto final aparado; nunca `?busca=` vazio', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.type(screen.getByLabelText('Buscar'), '  sil ');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?busca=sil'));
    expect(api.consultas.filter((q) => q !== '')).toEqual(['?busca=sil']);

    await u.clear(screen.getByLabelText('Buscar'));
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
    expect(api.consultas.some((q) => /busca=(&|$)/.test(q) || /etapa=(&|$)/.test(q))).toBe(false);
  });

  it('espaços antes do texto não vão na busca e nunca geram `?busca=` em branco', async () => {
    const api = await abrir();
    await userEvent.setup().type(screen.getByLabelText('Buscar'), '   x');

    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?busca=x'));
    expect(api.consultas.every((q) => q === '' || q === '?busca=x')).toBe(true);
  });

  it('a busca filtra pelo nome e a lista mostra só o resultado', async () => {
    await abrir();
    await userEvent.setup().type(screen.getByLabelText('Buscar'), 'SILVA');

    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(within(screen.getByRole('table')).getByText(SILVA.nomeClientePotencial)).toBeInTheDocument();
  });

  it('o filtro de etapa manda `?etapa=` em minúsculas, e "Todas as etapas" volta sem `?etapa=`', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Etapa'), 'negociacao');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?etapa=negociacao'));
    expect(await screen.findByText('Nenhuma oportunidade com esses filtros')).toBeInTheDocument();

    await u.selectOptions(screen.getByLabelText('Etapa'), 'todas');
    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe(''));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('busca e etapa combinadas vão na mesma consulta', async () => {
    const api = await abrir();
    const u = userEvent.setup();

    await u.selectOptions(screen.getByLabelText('Etapa'), 'proposta');
    await u.type(screen.getByLabelText('Buscar'), 'silva');

    await waitFor(() => expect(api.consultas[api.consultas.length - 1]).toBe('?busca=silva&etapa=proposta'));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
  });

  it('busca com caracteres especiais vai codificada, literal', async () => {
    const api = await abrir();
    await userEvent.setup().type(screen.getByLabelText('Buscar'), '50%_&x#');

    await waitFor(() => expect(api.caminhos).toContain(`/pipeline?busca=${encodeURIComponent('50%_&x#')}`));
  });

  it('etapa desconhecida (dado antigo): só aparece sem filtro de etapa', async () => {
    await abrir([SILVA, ANTIGA]);
    const u = userEvent.setup();
    expect(screen.getByText(ANTIGA.nomeClientePotencial)).toBeInTheDocument();

    await u.selectOptions(screen.getByLabelText('Etapa'), 'proposta');
    await waitFor(() => expect(screen.queryByText(ANTIGA.nomeClientePotencial)).not.toBeInTheDocument());
    expect(screen.getByText(SILVA.nomeClientePotencial)).toBeInTheDocument();
  });

  it('o id vai codificado (encodeURIComponent) no PUT (mover e editar) e no DELETE', async () => {
    const especial = oportunidade({ id: ID_ESPECIAL, nomeClientePotencial: 'Especial', etapaFunil: 'Lead' });
    const api = await abrir([especial, CLINICA]);
    const u = userEvent.setup();
    const cod = encodeURIComponent(ID_ESPECIAL);

    // Mover
    await u.selectOptions(screen.getByLabelText('Etapa de Especial'), 'contato');
    await waitFor(() => expect(api.puts).toHaveLength(1));
    await waitFor(() => expect(screen.getByLabelText('Etapa de Especial')).toBeEnabled());

    // Editar
    await u.click(screen.getByRole('button', { name: 'Editar Especial' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar oportunidade' });
    await u.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(api.puts).toHaveLength(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Remover
    await u.click(screen.getByRole('button', { name: 'Remover Especial' }));
    const remocao = await screen.findByRole('dialog', { name: 'Remover oportunidade' });
    await u.click(within(remocao).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(api.deletes).toHaveLength(1));

    expect(api.puts.map((p) => p.id)).toEqual([ID_ESPECIAL, ID_ESPECIAL]);
    expect(api.deletes).toEqual([ID_ESPECIAL]);
    expect(api.caminhos.filter((c) => c.includes(cod)).length).toBeGreaterThanOrEqual(3);
    for (const c of api.caminhos) expect(c.startsWith('/pipeline')).toBe(true);
    expect(api.caminhos.some((c) => c.includes('opp 1') || c.includes('#'))).toBe(false);
  });

  it('o módulo é global: nenhuma chamada tem obra no caminho', async () => {
    const api = await abrir();

    expect(api.caminhos.length).toBeGreaterThan(0);
    for (const caminho of api.caminhos) expect(caminho).toMatch(/^\/pipeline(\?|$)/);
  });
});
