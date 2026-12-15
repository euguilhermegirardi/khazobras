import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import {
  ANA,
  BRUNO,
  CAMINHO_DESTINATARIOS,
  destinatario,
  destinatariosApi,
  destinatariosComErro,
  envioApi,
  envioPreso,
  MODULOS,
  ROTA,
} from '@/test/notificarCliente';
import { server } from '@/test/server';

const user = () => userEvent.setup();

const botaoEnviar = () => screen.getByRole('button', { name: 'Notificar cliente' });
const caixa = (rotulo: string) => screen.getByRole('checkbox', { name: rotulo });

async function abrir(role: 'Admin' | 'Master' = 'Admin') {
  renderApp(ROTA, role);
  await screen.findByRole('list', { name: 'Clientes que vão receber o aviso' });
}

describe('Notificar cliente - quem vai receber', () => {
  it('mostra o carregando enquanto os destinatários não chegam e o botão de enviar fica desabilitado', async () => {
    let liberar: () => void = () => undefined;
    const porta = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(CAMINHO_DESTINATARIOS, async () => {
        await porta;
        return HttpResponse.json([ANA]);
      }),
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Carregando destinatários…')).toBeInTheDocument();
    expect(botaoEnviar()).toBeDisabled();
    liberar();
    expect(await screen.findByText('Ana Souza')).toBeInTheDocument();
  });

  it('lista os nomes dos clientes (só nomes) e usa o título e a descrição da tela', async () => {
    server.use(destinatariosApi([ANA, BRUNO]).handler);
    await abrir();

    const lista = screen.getByRole('list', { name: 'Clientes que vão receber o aviso' });
    expect(
      within(lista)
        .getAllByRole('listitem')
        .map((i) => i.textContent),
    ).toEqual(['Ana Souza', 'Bruno Lima']);
    expect(screen.getByRole('heading', { level: 1, name: 'Notificar cliente' })).toBeInTheDocument();
    expect(screen.getByText('Quem vai receber')).toBeInTheDocument();
  });

  it('nome comprido aparece inteiro e nome com HTML é renderizado como texto, nunca como marcação', async () => {
    const longo = `Condomínio ${'Muito Longo '.repeat(12)}Ltda`.trim();
    const html = '<img src=x onerror=alert(1)><b>negrito</b>';
    server.use(destinatariosApi([destinatario(1, longo), destinatario(2, html)]).handler);
    await abrir();

    const lista = screen.getByRole('list', { name: 'Clientes que vão receber o aviso' });
    expect(within(lista).getByText(longo)).toBeInTheDocument();
    expect(within(lista).getByText(html)).toBeInTheDocument();
    expect(lista.querySelector('img')).toBeNull();
    expect(lista.querySelector('b')).toBeNull();
  });

  it('sem cliente vinculado: aviso, link para Gestão de usuários só para o Master e envio desabilitado', async () => {
    server.use(destinatariosApi([]).handler);
    renderApp(ROTA, 'Master');

    expect(await screen.findByText('Esta obra ainda não tem cliente vinculado.')).toBeInTheDocument();
    // A sidebar do Master também tem um link "Gestão de usuários"; o do aviso fica na área principal.
    const principal = screen.getByRole('main');
    expect(within(principal).getByRole('link', { name: 'Gestão de usuários' })).toHaveAttribute(
      'href',
      '/admin/usuarios',
    );
    await user().click(caixa('Dashboard'));
    expect(botaoEnviar()).toBeDisabled();
  });

  it('sem cliente vinculado, o Admin não recebe link e é orientado a pedir a um Master', async () => {
    server.use(destinatariosApi([]).handler);
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Esta obra ainda não tem cliente vinculado.')).toBeInTheDocument();
    expect(screen.getByText(/Gestão de usuários \(peça a um Master\)/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Gestão de usuários' })).not.toBeInTheDocument();
    for (const link of within(screen.getByRole('main')).queryAllByRole('link')) {
      expect(link).not.toHaveAttribute('href', '/admin/usuarios');
    }
    await user().click(caixa('Dashboard'));
    expect(botaoEnviar()).toBeDisabled();
  });

  it('erro 500 mostra o código de suporte e "Tentar novamente" recarrega a lista', async () => {
    let falhar = true;
    server.use(
      http.get(CAMINHO_DESTINATARIOS, () =>
        falhar
          ? HttpResponse.json({ requestId: 'req-dest-500', message: 'Erro interno do servidor.' }, { status: 500 })
          : HttpResponse.json([ANA]),
      ),
    );
    renderApp(ROTA, 'Admin');

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Código para o suporte: req-dest-500');
    expect(botaoEnviar()).toBeDisabled();

    falhar = false;
    await user().click(within(alerta).getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Ana Souza')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('404 da obra mostra mensagem de erro com "Tentar novamente" e não habilita o envio', async () => {
    server.use(destinatariosComErro(404));
    renderApp(ROTA, 'Admin');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(botaoEnviar()).toBeDisabled();
  });
});

describe('Notificar cliente - seleção dos módulos', () => {
  it('mostra os 8 módulos com os rótulos do cliente, desmarcados, e o botão de enviar desabilitado', async () => {
    server.use(destinatariosApi([ANA]).handler);
    await abrir();

    const grupo = screen.getByRole('group', { name: 'Módulos atualizados' });
    const rotulos = within(grupo)
      .getAllByRole('checkbox')
      .map((c) => c.getAttribute('id'));
    expect(rotulos).toHaveLength(8);
    for (const { label } of MODULOS) {
      expect(within(grupo).getByRole('checkbox', { name: label })).not.toBeChecked();
    }
    expect(
      within(grupo)
        .getAllByText(/./)
        .map((n) => n.textContent),
    ).toEqual(MODULOS.map((m) => m.label));
    expect(botaoEnviar()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Limpar' })).toBeDisabled();
  });

  it('marcar habilita o envio e desmarcar o último volta a desabilitar', async () => {
    server.use(destinatariosApi([ANA]).handler);
    await abrir();
    const u = user();

    await u.click(caixa('Financeiro'));
    expect(caixa('Financeiro')).toBeChecked();
    expect(botaoEnviar()).toBeEnabled();

    await u.click(caixa('Financeiro'));
    expect(caixa('Financeiro')).not.toBeChecked();
    expect(botaoEnviar()).toBeDisabled();
  });

  it('"Marcar todos" marca os 8 e "Limpar" desmarca todos', async () => {
    server.use(destinatariosApi([ANA]).handler);
    await abrir();
    const u = user();

    await u.click(screen.getByRole('button', { name: 'Marcar todos' }));
    for (const { label } of MODULOS) expect(caixa(label)).toBeChecked();
    expect(botaoEnviar()).toBeEnabled();

    await u.click(screen.getByRole('button', { name: 'Limpar' }));
    for (const { label } of MODULOS) expect(caixa(label)).not.toBeChecked();
    expect(botaoEnviar()).toBeDisabled();
  });

  it('o texto da tela só promete o sino do cliente: nada de e-mail ou WhatsApp', async () => {
    server.use(destinatariosApi([ANA]).handler);
    await abrir();
    const u = user();

    expect(screen.getByText(/aparece no sino do topo do site do cliente/)).toBeInTheDocument();
    await u.click(caixa('Dashboard'));
    await u.click(botaoEnviar());
    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    expect(within(dialog).getByText(/sino/)).toBeInTheDocument();

    expect(document.body.textContent).not.toMatch(/e-?mail|whats ?app|sms/i);
  });
});

describe('Notificar cliente - envio', () => {
  it('confirmação cita o número de clientes e os módulos em ordem fixa (a da sidebar do cliente), não na ordem do clique', async () => {
    server.use(destinatariosApi([ANA, BRUNO]).handler);
    await abrir();
    const u = user();

    await u.click(caixa('Projetos'));
    await u.click(caixa('Financeiro'));
    await u.click(caixa('Relatório mensal'));
    await u.click(botaoEnviar());

    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    expect(
      within(dialog).getByText('Avisar 2 clientes sobre: Financeiro, Relatório mensal e Projetos?'),
    ).toBeInTheDocument();
  });

  it('com um cliente e um módulo a frase fica no singular e sem "e"', async () => {
    server.use(destinatariosApi([ANA]).handler);
    await abrir();
    const u = user();

    await u.click(caixa('Fechamento'));
    await u.click(botaoEnviar());

    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    expect(within(dialog).getByText('Avisar 1 cliente sobre: Fechamento?')).toBeInTheDocument();
  });

  it('cancelar a confirmação não envia nada, mantém a seleção e devolve o foco ao botão que abriu', async () => {
    const envio = envioApi(1);
    server.use(destinatariosApi([ANA]).handler, envio.handler);
    await abrir();
    const u = user();

    await u.click(caixa('Dashboard'));
    await u.click(botaoEnviar());
    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(envio.corpos).toHaveLength(0);
    expect(caixa('Dashboard')).toBeChecked();
    await waitFor(() => expect(botaoEnviar()).toHaveFocus());
  });

  it('Esc fecha o diálogo fora do envio, não envia e devolve o foco ao botão', async () => {
    const envio = envioApi(1);
    server.use(destinatariosApi([ANA]).handler, envio.handler);
    await abrir();
    const u = user();

    await u.click(caixa('Dashboard'));
    await u.click(botaoEnviar());
    await screen.findByRole('dialog', { name: 'Notificar cliente' });
    await u.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(envio.corpos).toHaveLength(0);
    await waitFor(() => expect(botaoEnviar()).toHaveFocus());
  });

  it('envia o corpo exato {"modulos":[...]} com chaves minúsculas e "fechamento" (nunca "medicoes"), avisa o sucesso e limpa a seleção', async () => {
    const envio = envioApi(2);
    server.use(destinatariosApi([ANA, BRUNO]).handler, envio.handler);
    await abrir();
    const u = user();

    await u.click(caixa('Fechamento'));
    await u.click(caixa('Relatório fotográfico'));
    await u.click(caixa('Dashboard'));
    await u.click(botaoEnviar());
    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));

    expect(await screen.findByText('Aviso enviado a 2 clientes.')).toBeInTheDocument();
    // A ordem do array no corpo não faz parte do contrato (o backend valida o conjunto); o conteúdo sim.
    expect(envio.corpos).toHaveLength(1);
    const corpo = envio.corpos[0] as { modulos: string[] };
    expect(Object.keys(corpo)).toEqual(['modulos']);
    expect([...corpo.modulos].sort()).toEqual(['dashboard', 'fechamento', 'relatorio-fotografico']);
    expect(JSON.stringify(corpo)).not.toContain('medicoes');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    for (const { label } of MODULOS) expect(caixa(label)).not.toBeChecked();
    expect(botaoEnviar()).toBeDisabled();
  });

  it('o sucesso usa o número devolvido pelo servidor ("1 cliente" no singular)', async () => {
    server.use(destinatariosApi([ANA, BRUNO]).handler, envioApi(1).handler);
    await abrir();
    const u = user();

    await u.click(caixa('Contratos'));
    await u.click(botaoEnviar());
    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));

    expect(await screen.findByText('Aviso enviado a 1 cliente.')).toBeInTheDocument();
  });

  it('mexer na seleção depois do sucesso some com o alerta de sucesso', async () => {
    server.use(destinatariosApi([ANA]).handler, envioApi(1).handler);
    await abrir();
    const u = user();

    await u.click(caixa('Contratos'));
    await u.click(botaoEnviar());
    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    await screen.findByText('Aviso enviado a 1 cliente.');

    await u.click(caixa('Projetos'));
    expect(screen.queryByText('Aviso enviado a 1 cliente.')).not.toBeInTheDocument();
  });
});

describe('Notificar cliente - envio duplo e travas durante o envio', () => {
  it('duplo clique em "Enviar aviso" gera um único POST', async () => {
    const envio = envioPreso(1);
    server.use(destinatariosApi([ANA]).handler, envio.handler);
    await abrir();
    const u = user();

    await u.click(caixa('Financeiro'));
    await u.click(botaoEnviar());
    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    const confirmar = within(dialog).getByRole('button', { name: 'Enviar aviso' });
    await u.dblClick(confirmar);

    await waitFor(() => expect(envio.corpos).toHaveLength(1));
    expect(within(dialog).getByRole('button', { name: 'Enviando…' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    envio.liberar();
    expect(await screen.findByText('Aviso enviado a 1 cliente.')).toBeInTheDocument();
    expect(envio.corpos).toHaveLength(1);
  });

  it('durante o envio Esc, clique fora e o X não fecham o diálogo (e o X nem aparece)', async () => {
    const envio = envioPreso(1);
    server.use(destinatariosApi([ANA]).handler, envio.handler);
    await abrir();
    const u = user();

    await u.click(caixa('Financeiro'));
    await u.click(botaoEnviar());
    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    expect(within(dialog).getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    await waitFor(() => expect(envio.corpos).toHaveLength(1));

    await u.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Notificar cliente' })).toBeInTheDocument();
    // O Radix põe `pointer-events: none` no body com o diálogo aberto; o clique fora é o pointerdown no documento.
    fireEvent.pointerDown(document.body);
    fireEvent.pointerUp(document.body);
    fireEvent.click(document.body);
    expect(screen.getByRole('dialog', { name: 'Notificar cliente' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Fechar' })).not.toBeInTheDocument();

    envio.liberar();
    expect(await screen.findByText('Aviso enviado a 1 cliente.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(envio.corpos).toHaveLength(1);
  });
});
