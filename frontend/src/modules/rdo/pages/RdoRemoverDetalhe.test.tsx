import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { erro500, rdo, RDO_QUINTA, RDO_SEXTA, rdoApi, RDOS_TRES, ROTA } from '@/test/rdo';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

async function abrir(lista = RDOS_TRES) {
  const api = rdoApi(lista);
  server.use(...api.handlers);
  renderApp(ROTA, 'Admin');
  await screen.findByRole('table');
  return api;
}

const semDialogo = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('RDO - remover', () => {
  it('pede confirmação em linguagem clara (exclusão definitiva) e só apaga ao confirmar', async () => {
    const api = await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover RDO de 17/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover RDO' });
    expect(dialog).toHaveTextContent('Remover o RDO de 17/12/2026?');
    expect(dialog).toHaveTextContent('A exclusão é definitiva e não pode ser desfeita.');
    expect(api.deletes).toHaveLength(0);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await semDialogo();
    expect(await screen.findByText('RDO removido.')).toBeInTheDocument();
    expect(api.deletes).toEqual([RDO_QUINTA.id]);
    expect(api.obras).toContain('44444444-4444-4444-4444-444444444444');
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Remover RDO de 17/12/2026' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: 'Remover RDO de 18/12/2026' })).toBeInTheDocument();
  });

  it('Cancelar não apaga nada', async () => {
    const api = await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover RDO de 18/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover RDO' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await semDialogo();
    expect(api.deletes).toHaveLength(0);
    expect(screen.queryByText('RDO removido.')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Remover RDO de/ })).toHaveLength(3);
  });

  it('removeu o último RDO: a lista vai para o estado vazio', async () => {
    await abrir([RDO_SEXTA]);
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Remover RDO de 18/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover RDO' });
    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await screen.findByText('Nenhum RDO registrado')).toBeInTheDocument();
  });

  it('já removido por outra pessoa (404): avisa no diálogo, que continua aberto, e a lista se atualiza', async () => {
    const api = await abrir();
    const u = user();
    await u.click(screen.getByRole('button', { name: 'Remover RDO de 18/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover RDO' });
    api.definir([RDO_QUINTA]);

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await within(dialog).findByText(/RDO não encontrado: ele já pode ter sido removido/)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Remover RDO' })).toBeInTheDocument();
    expect(screen.queryByText('RDO removido.')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Remover RDO de 18/12/2026' })).not.toBeInTheDocument(),
    );
  });

  it('erro 500 ao remover: mostra o código de suporte e não some com a linha', async () => {
    await abrir();
    server.use(http.delete(`${API}/obras/:obraId/rdo/:id`, () => erro500()));
    const u = user();
    await u.click(screen.getByRole('button', { name: 'Remover RDO de 18/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover RDO' });

    await u.click(within(dialog).getByRole('button', { name: 'Remover' }));

    expect(await within(dialog).findByText('Código para o suporte: req-rdo-500')).toBeInTheDocument();
    expect(screen.queryByText('RDO removido.')).not.toBeInTheDocument();
  });
});

describe('RDO - ver detalhe', () => {
  it('abre somente leitura com clima, condição, equipe em tabela com total, textos, autor e datas', async () => {
    const api = await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Ver RDO de 18/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'RDO de 18/12/2026' });

    expect(await within(dialog).findByText('Concretagem da laje do 2º pavimento.')).toBeInTheDocument();
    expect(api.detalhes).toEqual([RDO_SEXTA.id]);
    expect(within(dialog).getByText('Diário de 18/12/2026 (sexta-feira), somente leitura')).toBeInTheDocument();
    expect(within(dialog).getByText('Clima da manhã')).toBeInTheDocument();
    expect(within(dialog).getByText('Chuva forte')).toBeInTheDocument();
    expect(within(dialog).getByText('Parcial')).toBeInTheDocument();

    const tabela = within(dialog).getByRole('table');
    expect(within(tabela).getByRole('row', { name: 'Pedreiro 4' })).toBeInTheDocument();
    expect(within(tabela).getByRole('row', { name: 'Servente 2' })).toBeInTheDocument();
    expect(within(tabela).getByRole('row', { name: 'Total de pessoas 6' })).toBeInTheDocument();

    expect(within(dialog).getByText('Chuva forte às 15h; serviço externo parado.')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Registrado por Eng\. Teste em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}\./),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Última atualização em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}\./)).toBeInTheDocument();
    // Somente leitura: nenhum campo nem botão de salvar.
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Salvar|Registrar/ })).not.toBeInTheDocument();
  });

  it('preserva as quebras de linha dos textos e mostra "Não informado" no que ficou vazio', async () => {
    await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Ver RDO de 17/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'RDO de 17/12/2026' });

    const servicos = await within(dialog).findByText(
      (_, el) => el?.tagName === 'P' && el.textContent === 'Armação dos pilares.\nConferência das formas.',
    );
    expect(servicos).toBeInTheDocument();
    expect(within(dialog).getByText('Nenhuma função informada.')).toBeInTheDocument();
    expect(within(dialog).getByText('Não informado')).toBeInTheDocument();
    expect(within(dialog).getByText('Material de amanhã já está na obra.')).toBeInTheDocument();
  });

  it('autor desconhecido não quebra o detalhe', async () => {
    await abrir([rdo({ criadoPor: null })]);
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Ver RDO de 18/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'RDO de 18/12/2026' });

    expect(await within(dialog).findByText(/Registrado por autor não informado em/)).toBeInTheDocument();
  });

  it('texto vindo da API é sempre texto: marcação HTML aparece literal', async () => {
    await abrir([rdo({ servicosExecutados: '<img src=x onerror=alert(1)> <b>negrito</b>' })]);
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Ver RDO de 18/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'RDO de 18/12/2026' });

    expect(await within(dialog).findByText('<img src=x onerror=alert(1)> <b>negrito</b>')).toBeInTheDocument();
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.querySelector('b')).toBeNull();
  });

  it('falha no detalhe: mostra o erro com "Tentar novamente" e o título continua', async () => {
    await abrir();
    let falhar = true;
    server.use(
      http.get(`${API}/obras/:obraId/rdo/:id`, () => (falhar ? erro500('req-ver') : HttpResponse.json(RDO_SEXTA))),
    );
    const u = user();
    await u.click(screen.getByRole('button', { name: 'Ver RDO de 18/12/2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'RDO de 18/12/2026' });

    expect(await within(dialog).findByText('Código para o suporte: req-ver')).toBeInTheDocument();
    falhar = false;
    await u.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(dialog).findByText('Concretagem da laje do 2º pavimento.')).toBeInTheDocument();
  });
});
