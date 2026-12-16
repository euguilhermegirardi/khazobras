import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Oportunidade } from '@/interfaces/pipeline';
import { renderApp } from '@/test/helpers';
import { ANTIGA, CASA, erro500, erroJson, OPORTUNIDADES, pipelineApi, ROTA, SILVA } from '@/test/pipeline';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir(lista: Oportunidade[] = OPORTUNIDADES) {
  const api = pipelineApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

const seletor = (nome: string) => screen.getByLabelText(`Etapa de ${nome}`) as HTMLSelectElement;
const kpi = (rotulo: string) => screen.getByText(rotulo).nextElementSibling as HTMLElement;

describe('Pipeline - mover de etapa pelo seletor da linha', () => {
  it('PUT com nome, valor e probabilidade ATUAIS (corpo exato, etapa em minúsculas) e avisa', async () => {
    const api = await abrir();
    const u = user();

    await u.selectOptions(seletor(SILVA.nomeClientePotencial), 'negociacao');

    expect(await screen.findByText('Oportunidade movida.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        id: SILVA.id,
        body: {
          nomeClientePotencial: 'Reforma Silva',
          valorEstimado: 150000.5,
          probabilidade: 60,
          etapaFunil: 'negociacao',
        },
      },
    ]);
    await waitFor(() => expect(seletor(SILVA.nomeClientePotencial)).toHaveValue('negociacao'));
    // Valor e probabilidade seguem iguais (o servidor, como o real, zeraria se faltassem).
    const tr = seletor(SILVA.nomeClientePotencial).closest('tr') as HTMLElement;
    expect(within(tr).getAllByRole('cell')[2]).toHaveTextContent(/^R\$\s150\.000,50$/);
    expect(within(tr).getAllByRole('cell')[3]).toHaveTextContent(/^60%$/);
  });

  it('linha sem valor e sem probabilidade move reenviando null (não 0, não omitido)', async () => {
    const api = await abrir();

    await user().selectOptions(seletor(CASA.nomeClientePotencial), 'contato');

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({
      nomeClientePotencial: 'Casa de praia Ferreira',
      valorEstimado: null,
      probabilidade: null,
      etapaFunil: 'contato',
    });
    expect(Object.keys(api.puts[0]?.body ?? {}).sort()).toEqual(
      ['etapaFunil', 'nomeClientePotencial', 'probabilidade', 'valorEstimado'].sort(),
    );
  });

  it('mover para Ganho/Perdido não mexe na probabilidade (sem regra cruzada)', async () => {
    const api = await abrir();
    const u = user();

    await u.selectOptions(seletor(SILVA.nomeClientePotencial), 'ganho');
    await waitFor(() => expect(api.puts).toHaveLength(1));
    await waitFor(() => expect(seletor(SILVA.nomeClientePotencial)).toBeEnabled());
    await u.selectOptions(seletor(SILVA.nomeClientePotencial), 'perdido');
    await waitFor(() => expect(api.puts).toHaveLength(2));

    expect(api.puts[0]?.body).toMatchObject({ probabilidade: 60, etapaFunil: 'ganho' });
    expect(api.puts[1]?.body).toMatchObject({ probabilidade: 60, etapaFunil: 'perdido' });
  });

  it('qualquer etapa vai para qualquer outra, inclusive voltar (de Ganho para Lead)', async () => {
    const api = await abrir();

    await user().selectOptions(seletor('Clínica Odontológica Sorriso'), 'lead');

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body.etapaFunil).toBe('lead');
    await waitFor(() => expect(seletor('Clínica Odontológica Sorriso')).toHaveValue('lead'));
  });

  it('os indicadores acompanham o movimento (de Proposta para Ganho: em aberto cai, ganhas sobe)', async () => {
    await abrir();
    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^3$/));

    await user().selectOptions(seletor(SILVA.nomeClientePotencial), 'ganho');

    await waitFor(() => expect(kpi('Oportunidades em aberto')).toHaveTextContent(/^2$/));
    expect(kpi('Ganhas')).toHaveTextContent(/^2$/);
    expect(kpi('Valor em aberto')).toHaveTextContent(/^R\$\s0,00$/);
  });

  it('seletores travados durante o movimento (todos); soltam ao terminar', async () => {
    const api = await abrir();
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.put(`${API}/pipeline/:id`, async ({ request }) => {
        api.puts.push({ id: SILVA.id, body: (await request.json()) as Record<string, unknown> });
        await portao;
        return HttpResponse.json({ ...SILVA, etapaFunil: 'Contato' });
      }),
    );

    await user().selectOptions(seletor(SILVA.nomeClientePotencial), 'contato');

    await waitFor(() => expect(seletor(SILVA.nomeClientePotencial)).toBeDisabled());
    for (const s of screen.getAllByLabelText(/^Etapa de /)) expect(s).toBeDisabled();
    expect(api.puts).toHaveLength(1);
    liberar();
    await waitFor(() => expect(seletor(SILVA.nomeClientePotencial)).toBeEnabled());
    for (const s of screen.getAllByLabelText(/^Etapa de /)) expect(s).toBeEnabled();
  });

  it('falha 500: Alert com o código do suporte ACIMA da tabela e a linha continua na etapa anterior', async () => {
    await abrir();
    server.use(http.put(`${API}/pipeline/:id`, () => erro500('req-pipeline-mover')));

    await user().selectOptions(seletor(SILVA.nomeClientePotencial), 'ganho');

    const texto = await screen.findByText('Código para o suporte: req-pipeline-mover');
    const alerta = screen.getByRole('alert');
    expect(alerta).toContainElement(texto);
    expect(alerta.compareDocumentPosition(screen.getByRole('table')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('Oportunidade movida.')).not.toBeInTheDocument();
    await waitFor(() => expect(seletor(SILVA.nomeClientePotencial)).toBeEnabled());
    expect(seletor(SILVA.nomeClientePotencial)).toHaveValue('proposta');
  });

  it('falha 403: mensagem de permissão e a linha não muda', async () => {
    await abrir();
    server.use(http.put(`${API}/pipeline/:id`, () => erroJson(403)));

    await user().selectOptions(seletor(SILVA.nomeClientePotencial), 'ganho');

    expect(await screen.findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
    await waitFor(() => expect(seletor(SILVA.nomeClientePotencial)).toHaveValue('proposta'));
  });

  it('404 (removida por outra pessoa): mensagem, lista relida e a linha some', async () => {
    const api = await abrir();
    const antes = api.gets;
    api.definir(OPORTUNIDADES.filter((o) => o.id !== SILVA.id));

    await user().selectOptions(seletor(SILVA.nomeClientePotencial), 'ganho');

    expect(
      await screen.findByText('Oportunidade não encontrada: ela pode ter sido removida. A lista foi atualizada.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(api.gets).toBeGreaterThan(antes));
    await waitFor(() => expect(screen.queryByText(SILVA.nomeClientePotencial)).not.toBeInTheDocument());
  });

  it('o aviso de sucesso e o erro anterior somem ao iniciar a próxima ação', async () => {
    await abrir();
    const u = user();
    let falhar = true;
    server.use(
      http.put(`${API}/pipeline/:id`, async ({ request }) => {
        if (falhar) return erro500('req-pipeline-x');
        return HttpResponse.json({ ...SILVA, ...((await request.json()) as object), etapaFunil: 'Ganho' });
      }),
    );

    await u.selectOptions(seletor(SILVA.nomeClientePotencial), 'ganho');
    expect(await screen.findByText('Código para o suporte: req-pipeline-x')).toBeInTheDocument();
    await waitFor(() => expect(seletor(SILVA.nomeClientePotencial)).toBeEnabled());

    falhar = false;
    await u.selectOptions(seletor(SILVA.nomeClientePotencial), 'ganho');
    expect(await screen.findByText('Oportunidade movida.')).toBeInTheDocument();
    expect(screen.queryByText('Código para o suporte: req-pipeline-x')).not.toBeInTheDocument();
  });

  it('etapa desconhecida: o seletor tem nome acessível claro (da linha) e a opção mostra o texto cru com "(antiga)"', async () => {
    await abrir([SILVA, ANTIGA]);

    const s = screen.getByRole('combobox', { name: `Etapa de ${ANTIGA.nomeClientePotencial}` });
    expect(s).toHaveDisplayValue('Em análise (antiga)');
    expect(screen.getByRole('combobox', { name: `Etapa de ${SILVA.nomeClientePotencial}` })).toBeInTheDocument();
  });

  it('etapa desconhecida: opção "(antiga)" desabilitada na linha, selecionada; escolher uma etapa válida corrige', async () => {
    const api = await abrir([SILVA, ANTIGA]);
    const s = seletor(ANTIGA.nomeClientePotencial);

    expect(s).toHaveValue('Em análise');
    const fora = within(s).getByRole('option', { name: 'Em análise (antiga)' });
    expect(fora).toBeDisabled();
    // A linha normal não tem a opção "(antiga)".
    expect(within(seletor(SILVA.nomeClientePotencial)).queryByRole('option', { name: /\(antiga\)/ })).toBeNull();

    await user().selectOptions(s, 'proposta');

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.body).toEqual({
      nomeClientePotencial: ANTIGA.nomeClientePotencial,
      valorEstimado: 128000,
      probabilidade: 50,
      etapaFunil: 'proposta',
    });
    await waitFor(() => expect(seletor(ANTIGA.nomeClientePotencial)).toHaveValue('proposta'));
    expect(within(seletor(ANTIGA.nomeClientePotencial)).queryByRole('option', { name: /\(antiga\)/ })).toBeNull();
  });
});
