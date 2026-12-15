import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  EMPRESA_PREENCHIDA,
  empresaGet,
  EQUIPE_TRES,
  equipeListaApi,
  erro500,
  erroJson,
  ROTA,
  senhaApi,
} from '@/test/administracao';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';
import { loadSession } from '@/services/session';

// Senhas sintéticas de teste (nunca reais).
const ATUAL = 'SenhaAntiga1'; // trellis:allow-secret (fixture sintética)
const NOVA = 'NovaSenha567'; // trellis:allow-secret (fixture sintética)

const user = () => userEvent.setup();

const atual = () => screen.getByLabelText('Senha atual');
const nova = () => screen.getByLabelText('Nova senha');
const confirmar = () => screen.getByLabelText('Confirmar nova senha');
const ALTERAR = 'Alterar senha';

/** Abre a tela, vai à aba Segurança e devolve o controle da API de senha. */
async function abrirSeguranca(api = senhaApi(), role: 'Admin' | 'Master' | 'Client' = 'Admin') {
  server.use(empresaGet(EMPRESA_PREENCHIDA), equipeListaApi(EQUIPE_TRES).handler, api.handler);
  renderApp(ROTA, role);
  const u = user();
  await u.click(await screen.findByRole('tab', { name: 'Segurança' }));
  await screen.findByRole('form', { name: 'Alterar minha senha' });
  return { api, u };
}

async function preencher(u: ReturnType<typeof user>, a = ATUAL, n = NOVA, c = n) {
  await u.type(atual(), a);
  await u.type(nova(), n);
  await u.type(confirmar(), c);
}

describe('Administração - segurança: troca da própria senha', () => {
  it('sucesso (204): o corpo leva só senhaAtual e novaSenha, os campos são limpos e há aviso de sucesso', async () => {
    const { api, u } = await abrirSeguranca();

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    expect(await screen.findByText('Senha alterada com sucesso.')).toBeInTheDocument();
    expect(api.corpos).toHaveLength(1);
    expect(api.corpos[0]).toEqual({ senhaAtual: ATUAL, novaSenha: NOVA });
    expect(Object.keys(api.corpos[0] ?? {}).sort()).toEqual(['novaSenha', 'senhaAtual']);
    expect(atual()).toHaveValue('');
    expect(nova()).toHaveValue('');
    expect(confirmar()).toHaveValue('');
  });

  it('sucesso: a sessão continua aberta (o JWT não é revogado) e a tela segue na Administração', async () => {
    const { u } = await abrirSeguranca();

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    await screen.findByText('Senha alterada com sucesso.');
    expect(loadSession()).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Administração' })).toBeInTheDocument();
  });

  it('os campos são type=password e têm autoComplete current-password / new-password', async () => {
    await abrirSeguranca();

    expect(atual()).toHaveAttribute('type', 'password');
    expect(nova()).toHaveAttribute('type', 'password');
    expect(confirmar()).toHaveAttribute('type', 'password');
    expect(atual()).toHaveAttribute('autocomplete', 'current-password');
    expect(nova()).toHaveAttribute('autocomplete', 'new-password');
    expect(confirmar()).toHaveAttribute('autocomplete', 'new-password');
  });

  it('mostrar/ocultar alterna só o campo escolhido e volta a ocultar', async () => {
    const { u } = await abrirSeguranca();

    await u.click(screen.getByRole('button', { name: 'Mostrar nova senha' }));
    expect(nova()).toHaveAttribute('type', 'text');
    expect(atual()).toHaveAttribute('type', 'password');
    expect(confirmar()).toHaveAttribute('type', 'password');

    await u.click(screen.getByRole('button', { name: 'Ocultar nova senha' }));
    expect(nova()).toHaveAttribute('type', 'password');
  });

  it('o aviso sobre sessões abertas (JWT sem revogação) está na tela', async () => {
    await abrirSeguranca();

    const aviso = screen.getByText(/continuam válidas até expirarem, em até 8 horas/);
    expect(aviso).toBeInTheDocument();
    // Aviso fixo e informativo: não é um alerta (role="alert" anunciaria a cada abertura da aba).
    expect(aviso.closest('[data-slot="alert"]')).toHaveAttribute('role', 'status');
  });

  it('400 "Senha atual incorreta.": a mensagem fica no campo, a sessão NÃO é encerrada e o usuário continua na tela', async () => {
    const { api, u } = await abrirSeguranca(senhaApi(() => erroJson(400, { message: 'Senha atual incorreta.' })));

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    await waitFor(() => expect(atual()).toHaveAccessibleDescription('Senha atual incorreta.'));
    expect(atual()).toBeInvalid();
    expect(api.corpos).toHaveLength(1);
    expect(loadSession()).not.toBeNull();
    expect(screen.queryByRole('heading', { name: 'Entrar' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Administração' })).toBeInTheDocument();
    expect(screen.queryByText('Senha alterada com sucesso.')).not.toBeInTheDocument();
    // O campo da nova senha não ganha erro por causa disso.
    expect(nova()).toBeValid();
  });

  it('401 (token expirado ou usuário removido): a sessão é encerrada e vai ao login', async () => {
    const { u } = await abrirSeguranca(senhaApi(() => erroJson(401)));

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(loadSession()).toBeNull();
  });

  it('403 (conta desativada): mensagem própria, sem desconectar', async () => {
    const { u } = await abrirSeguranca(senhaApi(() => erroJson(403)));

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    expect(
      await screen.findByText('Sua conta está desativada e não pode alterar a senha. Fale com um Master.'),
    ).toBeInTheDocument();
    expect(loadSession()).not.toBeNull();
    expect(screen.queryByText('Senha alterada com sucesso.')).not.toBeInTheDocument();
  });

  it('400 do servidor em NovaSenha (regra de senha): a mensagem vai ao campo da nova senha', async () => {
    const { u } = await abrirSeguranca(
      senhaApi(() => erroJson(400, { errors: { NovaSenha: ['A nova senha não pode ser igual à atual.'] } })),
    );

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    await waitFor(() => expect(nova()).toHaveAccessibleDescription('A nova senha não pode ser igual à atual.'));
    expect(atual()).toBeValid();
  });

  it('400 do servidor em SenhaAtual (campo): a mensagem vai ao campo da senha atual', async () => {
    const { u } = await abrirSeguranca(
      senhaApi(() => erroJson(400, { errors: { SenhaAtual: ['Informe a senha atual.'] } })),
    );

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    await waitFor(() => expect(atual()).toHaveAccessibleDescription('Informe a senha atual.'));
  });

  it('500: alerta com o código do suporte, sem eco de senha, e os campos seguem preenchidos para tentar de novo', async () => {
    const { u } = await abrirSeguranca(senhaApi(() => erro500('req-senha-1')));

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    expect(await screen.findByText('Código para o suporte: req-senha-1')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(ATUAL);
    expect(document.body.textContent).not.toContain(NOVA);
    expect(loadSession()).not.toBeNull();
    expect(screen.queryByText('Senha alterada com sucesso.')).not.toBeInTheDocument();
  });

  it('o botão fica desabilitado durante o envio e a chamada acontece uma vez só', async () => {
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    const api = senhaApi(async () => {
      await portao;
      return new HttpResponse(null, { status: 204 });
    });
    const { u } = await abrirSeguranca(api);

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));
    expect(await screen.findByRole('button', { name: 'Alterando…' })).toBeDisabled();
    liberar();

    expect(await screen.findByText('Senha alterada com sucesso.')).toBeInTheDocument();
    expect(api.corpos).toHaveLength(1);
  });
});

describe('Administração - segurança: validação no navegador (a API nem é chamada)', () => {
  it('campos vazios: pede cada um', async () => {
    const { api, u } = await abrirSeguranca();

    await u.click(screen.getByRole('button', { name: ALTERAR }));

    await waitFor(() => expect(atual()).toHaveAccessibleDescription('Informe a senha atual.'));
    expect(nova()).toHaveAccessibleDescription('Informe a nova senha.');
    expect(confirmar()).toHaveAccessibleDescription('Repita a nova senha.');
    expect(api.corpos).toHaveLength(0);
  });

  it.each([
    ['curta', 'Ab1'],
    ['sem maiúscula', 'novasenha567'],
    ['sem minúscula', 'NOVASENHA567'],
    ['sem número', 'NovaSenhaSemNumero'],
  ])('nova senha fraca (%s) é recusada', async (_nome, fraca) => {
    const { api, u } = await abrirSeguranca();

    await preencher(u, ATUAL, fraca);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    await waitFor(() => expect(nova()).toBeInvalid());
    expect(nova()).toHaveAccessibleDescription(/A senha deve/);
    expect(api.corpos).toHaveLength(0);
  });

  it('confirmação diferente da nova senha é recusada', async () => {
    const { api, u } = await abrirSeguranca();

    await preencher(u, ATUAL, NOVA, 'OutraSenha999');
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    await waitFor(() => expect(confirmar()).toHaveAccessibleDescription('A confirmação não é igual à nova senha.'));
    expect(api.corpos).toHaveLength(0);
  });

  it('nova senha igual à atual é recusada', async () => {
    const { api, u } = await abrirSeguranca();

    await preencher(u, NOVA, NOVA);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    await waitFor(() => expect(nova()).toHaveAccessibleDescription('A nova senha deve ser diferente da atual.'));
    expect(api.corpos).toHaveLength(0);
  });

  it('senha acima de 256 caracteres é recusada; com 256 é aceita', async () => {
    const { api, u } = await abrirSeguranca();
    const longa = `Aa1${'x'.repeat(254)}`; // 257
    const noLimite = `Aa1${'x'.repeat(253)}`; // 256

    await u.type(atual(), ATUAL);
    await u.click(nova());
    await u.paste(longa);
    await u.click(confirmar());
    await u.paste(longa);
    await u.click(screen.getByRole('button', { name: ALTERAR }));
    await waitFor(() => expect(nova()).toHaveAccessibleDescription(/no máximo 256/));
    expect(api.corpos).toHaveLength(0);

    await u.clear(nova());
    await u.click(nova());
    await u.paste(noLimite);
    await u.clear(confirmar());
    await u.click(confirmar());
    await u.paste(noLimite);
    await u.click(screen.getByRole('button', { name: ALTERAR }));
    await screen.findByText('Senha alterada com sucesso.');
    expect(api.corpos[0]).toEqual({ senhaAtual: ATUAL, novaSenha: noLimite });
  });

  it('as senhas são enviadas exatamente como digitadas (sem trim)', async () => {
    const { api, u } = await abrirSeguranca();
    const comEspacos = ' NovaSenha567 ';

    await preencher(u, ATUAL, comEspacos);
    await u.click(screen.getByRole('button', { name: ALTERAR }));

    await screen.findByText('Senha alterada com sucesso.');
    expect(api.corpos[0]?.novaSenha).toBe(comEspacos);
  });
});

describe('Administração - segurança: nenhum rastro das senhas', () => {
  it('depois do sucesso não há senha em sessionStorage, localStorage, URL nem texto da página', async () => {
    const { u } = await abrirSeguranca();

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));
    await screen.findByText('Senha alterada com sucesso.');

    // `window.localStorage`: o teste só LÊ para provar que nada foi gravado lá (o lint proíbe o global em código de uso).
    const armazenado = JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...window.localStorage });
    expect(armazenado).not.toContain(ATUAL);
    expect(armazenado).not.toContain(NOVA);
    expect(window.localStorage.length).toBe(0);
    expect(window.location.href).not.toContain(NOVA);
    expect(window.location.href).not.toContain(ATUAL);
    expect(document.body.textContent).not.toContain(ATUAL);
    expect(document.body.textContent).not.toContain(NOVA);
  });

  it('com a senha atual errada também não há senha em storage, URL nem texto da página', async () => {
    const { u } = await abrirSeguranca(senhaApi(() => erroJson(400, { message: 'Senha atual incorreta.' })));

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));
    await waitFor(() => expect(atual()).toBeInvalid());

    const armazenado = JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...window.localStorage });
    expect(armazenado).not.toContain(ATUAL);
    expect(armazenado).not.toContain(NOVA);
    expect(window.location.href).not.toContain(NOVA);
    expect(document.body.textContent).not.toContain(ATUAL);
    expect(document.body.textContent).not.toContain(NOVA);
  });

  it('trocar de aba descarta as senhas digitadas (a aba inativa é desmontada)', async () => {
    const { u } = await abrirSeguranca();

    await preencher(u);
    expect(nova()).toHaveValue(NOVA);
    await u.click(screen.getByRole('tab', { name: 'Empresa' }));
    expect(await screen.findByRole('form', { name: 'Dados da empresa' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Nova senha')).not.toBeInTheDocument();

    await u.click(screen.getByRole('tab', { name: 'Segurança' }));
    await screen.findByRole('form', { name: 'Alterar minha senha' });
    expect(atual()).toHaveValue('');
    expect(nova()).toHaveValue('');
    expect(confirmar()).toHaveValue('');
  });

  it('o alerta de erro do 400 não repete as senhas e o campo do servidor não vira alerta geral', async () => {
    const { u } = await abrirSeguranca(senhaApi(() => erroJson(400, { message: 'Senha atual incorreta.' })));

    await preencher(u);
    await u.click(screen.getByRole('button', { name: ALTERAR }));
    await waitFor(() => expect(atual()).toBeInvalid());

    // A frase aparece uma só vez (no campo): não há segundo alerta geral repetindo o erro.
    const form = screen.getByRole('form', { name: 'Alterar minha senha' });
    expect(within(form).getAllByText('Senha atual incorreta.')).toHaveLength(1);
  });
});
