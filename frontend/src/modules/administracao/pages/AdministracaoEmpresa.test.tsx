import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  EMPRESA_PREENCHIDA,
  EMPRESA_VAZIA,
  empresaApi,
  equipeListaApi,
  erro500,
  erroJson,
  ROTA,
} from '@/test/administracao';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const user = () => userEvent.setup();

const campo = (rotulo: string) => screen.getByLabelText(rotulo);
const SALVAR = 'Salvar dados da empresa';

/** Abre a tela já com a empresa carregada (a equipe vem vazia: a tela sempre pede os dois). */
async function abrir(empresa = EMPRESA_PREENCHIDA, role: 'Admin' | 'Master' = 'Admin') {
  const api = empresaApi(empresa);
  server.use(...api.handlers, equipeListaApi([]).handler);
  renderApp(ROTA, role);
  await screen.findByRole('form', { name: 'Dados da empresa' });
  return api;
}

describe('Administração - empresa: quatro estados', () => {
  it('carregando: mostra o estado de espera e ainda não mostra o formulário', async () => {
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/empresa`, async () => {
        await portao;
        return HttpResponse.json(EMPRESA_PREENCHIDA);
      }),
      equipeListaApi([]).handler,
    );
    renderApp(ROTA, 'Admin');

    expect(await screen.findByText('Carregando dados da empresa…')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Dados da empresa' })).not.toBeInTheDocument();
    liberar();
    expect(await screen.findByRole('form', { name: 'Dados da empresa' })).toBeInTheDocument();
  });

  it('preenchida: cada campo mostra o valor da API e o aviso de "não cadastrada" não aparece', async () => {
    await abrir();

    expect(campo('Nome da empresa')).toHaveValue('Khaz Engenharia');
    expect(campo('CNPJ / CPF')).toHaveValue('12.345.678/0001-95');
    expect(campo('Engenheiro responsável')).toHaveValue('Rafael Monteiro');
    expect(campo('CREA')).toHaveValue('CREA-SP 0000000000');
    expect(campo('Telefone')).toHaveValue('(11) 4002-8922');
    expect(campo('E-mail')).toHaveValue('contato@khaz.example.com');
    expect(campo('Endereço da empresa')).toHaveValue('Rua das Flores, 100 - São Paulo/SP');
    expect(screen.queryByText(/ainda não foram cadastrados/)).not.toBeInTheDocument();
  });

  it('vazia (nome "" e updatedAt null): aviso informativo, campos vazios e nenhum erro', async () => {
    await abrir(EMPRESA_VAZIA);

    expect(screen.getByText(/Os dados da empresa ainda não foram cadastrados/)).toBeInTheDocument();
    expect(campo('Nome da empresa')).toHaveValue('');
    expect(campo('CNPJ / CPF')).toHaveValue('');
    expect(campo('E-mail')).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Tentar novamente')).not.toBeInTheDocument();
  });

  it('erro 500: mostra a mensagem com o código do suporte e "Tentar novamente" recarrega', async () => {
    let falhar = true;
    server.use(
      http.get(`${API}/empresa`, () => (falhar ? erro500('req-emp-1') : HttpResponse.json(EMPRESA_PREENCHIDA))),
      equipeListaApi([]).handler,
    );
    renderApp(ROTA, 'Admin');

    const alerta = await screen.findByText('Código para o suporte: req-emp-1');
    expect(alerta).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Dados da empresa' })).not.toBeInTheDocument();

    falhar = false;
    await user().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('form', { name: 'Dados da empresa' })).toBeInTheDocument();
    expect(campo('Nome da empresa')).toHaveValue('Khaz Engenharia');
  });

  it('Master também abre e edita a tela', async () => {
    await abrir(EMPRESA_PREENCHIDA, 'Master');
    expect(screen.getByRole('heading', { level: 1, name: 'Administração' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: SALVAR })).toBeEnabled();
  });
});

describe('Administração - empresa: salvar', () => {
  it('salvar com sucesso: PUT /empresa com o corpo completo, alerta de sucesso e o formulário segue com os dados salvos', async () => {
    const api = await abrir();
    const u = user();

    await u.clear(campo('Telefone'));
    await u.type(campo('Telefone'), '(11) 90000-1111');
    await u.click(screen.getByRole('button', { name: SALVAR }));

    expect(await screen.findByText('Dados da empresa salvos.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        nome: 'Khaz Engenharia',
        cnpjCpf: '12.345.678/0001-95',
        engenheiroResponsavel: 'Rafael Monteiro',
        crea: 'CREA-SP 0000000000',
        telefone: '(11) 90000-1111',
        email: 'contato@khaz.example.com',
        endereco: 'Rua das Flores, 100 - São Paulo/SP',
      },
    ]);
    expect(campo('Telefone')).toHaveValue('(11) 90000-1111');
    expect(screen.getByRole('button', { name: SALVAR })).toBeEnabled();
  });

  it('primeira gravação: o aviso de "não cadastrada" some depois de salvar', async () => {
    const api = await abrir(EMPRESA_VAZIA);
    const u = user();

    expect(screen.getByText(/ainda não foram cadastrados/)).toBeInTheDocument();
    await u.type(campo('Nome da empresa'), 'Khaz Engenharia');
    await u.click(screen.getByRole('button', { name: SALVAR }));

    expect(await screen.findByText('Dados da empresa salvos.')).toBeInTheDocument();
    expect(api.puts).toHaveLength(1);
    expect(screen.queryByText(/ainda não foram cadastrados/)).not.toBeInTheDocument();
  });

  it('campos vazios ou só com espaços viram null no corpo e os textos são aparados', async () => {
    const api = await abrir(EMPRESA_VAZIA);
    const u = user();

    await u.type(campo('Nome da empresa'), '   Khaz Engenharia   ');
    await u.type(campo('CREA'), '    ');
    await u.type(campo('Endereço da empresa'), '  Rua A, 1  ');
    await u.click(screen.getByRole('button', { name: SALVAR }));

    await screen.findByText('Dados da empresa salvos.');
    expect(api.puts).toEqual([
      {
        nome: 'Khaz Engenharia',
        cnpjCpf: null,
        engenheiroResponsavel: null,
        crea: null,
        telefone: null,
        email: null,
        endereco: 'Rua A, 1',
      },
    ]);
  });

  it('esvaziar um campo preenchido envia null (substituição completa)', async () => {
    const api = await abrir();
    const u = user();

    await u.clear(campo('E-mail'));
    await u.click(screen.getByRole('button', { name: SALVAR }));

    await screen.findByText('Dados da empresa salvos.');
    expect(api.puts[0]?.email).toBeNull();
    expect(api.puts[0]?.nome).toBe('Khaz Engenharia');
  });

  it('400 por campo: cada mensagem aparece no campo certo (Nome, CnpjCpf, Email) e não há alerta geral', async () => {
    server.use(
      http.get(`${API}/empresa`, () => HttpResponse.json(EMPRESA_PREENCHIDA)),
      equipeListaApi([]).handler,
      http.put(`${API}/empresa`, () =>
        erroJson(400, {
          title: 'One or more validation errors occurred.',
          status: 400,
          errors: {
            Nome: ['O nome da empresa é obrigatório.'],
            CnpjCpf: ['Informe um CPF ou CNPJ com 11 ou 14 dígitos.'],
            Email: ['Informe um e-mail válido.'],
          },
        }),
      ),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('form', { name: 'Dados da empresa' });

    await user().click(screen.getByRole('button', { name: SALVAR }));

    await waitFor(() =>
      expect(campo('Nome da empresa')).toHaveAccessibleDescription('O nome da empresa é obrigatório.'),
    );
    expect(campo('CNPJ / CPF')).toHaveAccessibleDescription('Informe um CPF ou CNPJ com 11 ou 14 dígitos.');
    expect(campo('E-mail')).toHaveAccessibleDescription('Informe um e-mail válido.');
    expect(campo('Nome da empresa')).toBeInvalid();
    expect(campo('CREA')).toBeValid();
    expect(screen.queryByText('Dados da empresa salvos.')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('400 com chave desconhecida cai num alerta geral, sem inventar campo', async () => {
    server.use(
      http.get(`${API}/empresa`, () => HttpResponse.json(EMPRESA_PREENCHIDA)),
      equipeListaApi([]).handler,
      http.put(`${API}/empresa`, () => erroJson(400, { errors: { Outro: ['Algo não permitido.'] } })),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('form', { name: 'Dados da empresa' });

    await user().click(screen.getByRole('button', { name: SALVAR }));

    expect(await screen.findByText('Algo não permitido.')).toBeInTheDocument();
  });

  it('500 ao salvar: alerta com o código do suporte e os dados digitados continuam no formulário', async () => {
    server.use(
      http.get(`${API}/empresa`, () => HttpResponse.json(EMPRESA_PREENCHIDA)),
      equipeListaApi([]).handler,
      http.put(`${API}/empresa`, () => erro500('req-put-9')),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('form', { name: 'Dados da empresa' });
    const u = user();

    await u.clear(campo('CREA'));
    await u.type(campo('CREA'), 'CREA-SP 99');
    await u.click(screen.getByRole('button', { name: SALVAR }));

    expect(await screen.findByText('Código para o suporte: req-put-9')).toBeInTheDocument();
    expect(campo('CREA')).toHaveValue('CREA-SP 99');
    expect(screen.queryByText('Dados da empresa salvos.')).not.toBeInTheDocument();
  });

  it('403 ao salvar: mostra a mensagem de permissão da API', async () => {
    server.use(
      http.get(`${API}/empresa`, () => HttpResponse.json(EMPRESA_PREENCHIDA)),
      equipeListaApi([]).handler,
      http.put(`${API}/empresa`, () => erroJson(403)),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('form', { name: 'Dados da empresa' });

    await user().click(screen.getByRole('button', { name: SALVAR }));

    expect(await screen.findByText('Você não tem permissão para esta ação.')).toBeInTheDocument();
  });

  it('o botão fica desabilitado durante o envio (sem envio duplo)', async () => {
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    let puts = 0;
    server.use(
      http.get(`${API}/empresa`, () => HttpResponse.json(EMPRESA_PREENCHIDA)),
      equipeListaApi([]).handler,
      http.put(`${API}/empresa`, async () => {
        puts += 1;
        await portao;
        return HttpResponse.json(EMPRESA_PREENCHIDA);
      }),
    );
    renderApp(ROTA, 'Admin');
    await screen.findByRole('form', { name: 'Dados da empresa' });
    const u = user();

    await u.click(screen.getByRole('button', { name: SALVAR }));
    const ocupado = await screen.findByRole('button', { name: 'Salvando…' });
    expect(ocupado).toBeDisabled();
    fireEvent.submit(screen.getByRole('form', { name: 'Dados da empresa' }));
    liberar();

    expect(await screen.findByText('Dados da empresa salvos.')).toBeInTheDocument();
    expect(puts).toBe(1);
  });
});

describe('Administração - empresa: validação no navegador (nada é enviado)', () => {
  const tentar = async (preencher: (u: ReturnType<typeof user>) => Promise<void> | void) => {
    const api = await abrir();
    const u = user();
    await preencher(u);
    await u.click(screen.getByRole('button', { name: SALVAR }));
    return api;
  };

  it('nome vazio é recusado', async () => {
    const api = await tentar((u) => u.clear(campo('Nome da empresa')));

    await waitFor(() => expect(campo('Nome da empresa')).toHaveAccessibleDescription('Informe o nome da empresa.'));
    expect(api.puts).toHaveLength(0);
  });

  it('nome só com espaços é recusado', async () => {
    const api = await tentar(async (u) => {
      await u.clear(campo('Nome da empresa'));
      await u.type(campo('Nome da empresa'), '    ');
    });

    await waitFor(() => expect(campo('Nome da empresa')).toBeInvalid());
    expect(api.puts).toHaveLength(0);
  });

  it('nome com 151 caracteres é recusado e com 150 é aceito', async () => {
    const api = await abrir();
    const u = user();

    fireEvent.change(campo('Nome da empresa'), { target: { value: 'a'.repeat(151) } });
    await u.click(screen.getByRole('button', { name: SALVAR }));
    await waitFor(() =>
      expect(campo('Nome da empresa')).toHaveAccessibleDescription('O nome aceita no máximo 150 caracteres.'),
    );
    expect(api.puts).toHaveLength(0);

    fireEvent.change(campo('Nome da empresa'), { target: { value: 'a'.repeat(150) } });
    await u.click(screen.getByRole('button', { name: SALVAR }));
    await screen.findByText('Dados da empresa salvos.');
    expect(api.puts).toHaveLength(1);
  });

  it.each([
    ['CNPJ só com dígitos', '12345678000195'],
    ['CNPJ pontuado', '12.345.678/0001-95'],
    ['CPF só com dígitos', '12345678909'],
    ['CPF pontuado', '123.456.789-09'],
    ['CPF com espaços', '123 456 789 09'],
  ])('documento aceito: %s', async (_nome, valor) => {
    const api = await abrir();
    fireEvent.change(campo('CNPJ / CPF'), { target: { value: valor } });
    await user().click(screen.getByRole('button', { name: SALVAR }));

    await screen.findByText('Dados da empresa salvos.');
    expect(api.puts[0]?.cnpjCpf).toBe(valor);
  });

  it.each([
    ['12 dígitos', '123456789012'],
    ['10 dígitos', '1234567890'],
    ['15 dígitos', '123456789012345'],
    ['letras no meio', '1234567890a'],
    ['mais de 20 caracteres', '12.345.678/0001-95 xx'],
  ])('documento recusado: %s', async (_nome, valor) => {
    const api = await abrir();
    fireEvent.change(campo('CNPJ / CPF'), { target: { value: valor } });
    await user().click(screen.getByRole('button', { name: SALVAR }));

    await waitFor(() => expect(campo('CNPJ / CPF')).toBeInvalid());
    expect(api.puts).toHaveLength(0);
  });

  it.each(['semarroba', 'a@', '@b.com', 'a b@c.com'])('e-mail inválido é recusado: %s', async (valor) => {
    const api = await abrir();
    fireEvent.change(campo('E-mail'), { target: { value: valor } });
    await user().click(screen.getByRole('button', { name: SALVAR }));

    await waitFor(() => expect(campo('E-mail')).toHaveAccessibleDescription('E-mail inválido.'));
    expect(api.puts).toHaveLength(0);
  });

  it('e-mail com mais de 255 caracteres é recusado', async () => {
    const api = await abrir();
    fireEvent.change(campo('E-mail'), { target: { value: `${'a'.repeat(250)}@b.com` } });
    await user().click(screen.getByRole('button', { name: SALVAR }));

    await waitFor(() =>
      expect(campo('E-mail')).toHaveAccessibleDescription('O e-mail aceita no máximo 255 caracteres.'),
    );
    expect(api.puts).toHaveLength(0);
  });

  it.each([
    ['Engenheiro responsável', 151],
    ['CREA', 31],
    ['Telefone', 31],
    ['Endereço da empresa', 301],
  ])('%s acima do limite (%i caracteres) é recusado', async (rotulo, tamanho) => {
    const api = await abrir();
    fireEvent.change(campo(rotulo), { target: { value: 'x'.repeat(tamanho) } });
    await user().click(screen.getByRole('button', { name: SALVAR }));

    await waitFor(() => expect(campo(rotulo)).toBeInvalid());
    expect(campo(rotulo)).toHaveAccessibleDescription(/aceita no máximo/);
    expect(api.puts).toHaveLength(0);
  });

  it.each([
    ['Engenheiro responsável', 150],
    ['CREA', 30],
    ['Telefone', 30],
    ['Endereço da empresa', 300],
  ])('%s exatamente no limite (%i) é aceito', async (rotulo, tamanho) => {
    const api = await abrir();
    fireEvent.change(campo(rotulo), { target: { value: 'x'.repeat(tamanho) } });
    await user().click(screen.getByRole('button', { name: SALVAR }));

    await screen.findByText('Dados da empresa salvos.');
    expect(api.puts).toHaveLength(1);
  });

  it('caractere de controle no endereço é recusado (a quebra de linha o próprio <input> já descarta)', async () => {
    const api = await abrir();
    fireEvent.change(campo('Endereço da empresa'), { target: { value: 'Rua A\u0001Rua B' } });
    await user().click(screen.getByRole('button', { name: SALVAR }));

    await waitFor(() => expect(campo('Endereço da empresa')).toBeInvalid());
    expect(api.puts).toHaveLength(0);
  });

  it('o formulário tem um rótulo associado a cada campo (acessibilidade)', async () => {
    await abrir();
    const form = screen.getByRole('form', { name: 'Dados da empresa' });
    for (const rotulo of [
      'Nome da empresa',
      'CNPJ / CPF',
      'Engenheiro responsável',
      'CREA',
      'Telefone',
      'E-mail',
      'Endereço da empresa',
    ]) {
      expect(within(form).getByLabelText(rotulo)).toBeInTheDocument();
    }
  });
});
