import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  auditoriaApi,
  dataLocal,
  DE_REMOVIDO,
  DO_SISTEMA,
  erro500,
  erroJson,
  gerar,
  registro,
  ROTA,
} from '@/test/auditoria';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

const abrir = (api: ReturnType<typeof auditoriaApi>) => {
  server.use(...api.handlers);
  return renderApp(ROTA, 'Master');
};

const linhaDe = (texto: string) => {
  const celula = screen.getAllByText(texto)[0];
  const linha = celula?.closest('tr');
  if (!linha) throw new Error(`linha de "${texto}" não encontrada`);
  return linha;
};

describe('Histórico - estados da lista', () => {
  it('carregando: mostra o skeleton e os filtros já montados', async () => {
    const api = auditoriaApi(gerar(2));
    const liberar = api.segurar();
    abrir(api);

    expect(await screen.findByText('Carregando histórico…')).toBeInTheDocument();
    expect(screen.getByLabelText('Buscar')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    liberar();
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('sucesso: cabeçalhos, uma linha por registro e total no rodapé', async () => {
    abrir(auditoriaApi(gerar(3)));
    const tabela = await screen.findByRole('table');

    const cabecalhos = within(tabela)
      .getAllByRole('columnheader')
      .map((c) => c.textContent);
    expect(cabecalhos).toEqual(['Data e hora', 'Quem', 'Ação', 'Entidade', 'Detalhes']);
    expect(tabela.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(screen.getByText('3 registros')).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 1')).toBeInTheDocument();
  });

  it('um único registro usa o singular', async () => {
    abrir(auditoriaApi(gerar(1)));
    expect(await screen.findByText('1 registro')).toBeInTheDocument();
  });

  it('vazio (nenhum registro no log): mensagem, sem tabela e sem "Limpar filtros"', async () => {
    abrir(auditoriaApi([]));

    expect(await screen.findByText('Nenhum registro no histórico')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
  });

  it('vazio por filtro: mensagem própria e UM só botão "Limpar filtros", que restaura a lista', async () => {
    const api = auditoriaApi(gerar(3));
    abrir(api);
    await screen.findByRole('table');

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'zzzz-nao-existe' } });

    expect(await screen.findByText('Nenhum registro com esses filtros')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const botoes = screen.getAllByRole('button', { name: 'Limpar filtros' });
    expect(botoes).toHaveLength(1);

    await userEvent.click(botoes[0]!);
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByLabelText('Buscar')).toHaveValue('');
  });

  it('erro 500: mensagem, código de suporte e "Tentar novamente" que recarrega', async () => {
    const api = auditoriaApi(gerar(2));
    api.forcarLista = () => erro500('req-historico-77');
    abrir(api);

    expect(await screen.findByText('Erro interno. Informe o código ao suporte.')).toBeInTheDocument();
    expect(screen.getByText('Código para o suporte: req-historico-77')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    api.forcarLista = null;
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.queryByText(/Código para o suporte/)).not.toBeInTheDocument();
  });

  it('403 da API: alerta de permissão, sem "Tentar novamente" e sem tabela', async () => {
    const api = auditoriaApi(gerar(2));
    api.forcarLista = () => erroJson(403);
    abrir(api);

    expect(await screen.findByText(/Você não tem permissão para ver o histórico/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('falha de rede na lista: mensagem de conexão e nova tentativa', async () => {
    const api = auditoriaApi(gerar(2));
    api.forcarLista = () => Response.error();
    abrir(api);

    expect(await screen.findByText('Não foi possível conectar ao servidor.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});

describe('Histórico - conteúdo das linhas', () => {
  it('data e hora em dd/MM/yyyy HH:mm no fuso do navegador', async () => {
    const r = registro({ createdAt: '2026-12-16T14:32:00Z' });
    const outra = registro({ id: 'c0000000-0000-0000-0000-000000000009', createdAt: '2026-01-02T03:04:00Z' });
    abrir(auditoriaApi([r, outra]));
    await screen.findByRole('table');

    const esperado = dataLocal('2026-12-16T14:32:00Z');
    expect(esperado).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
    expect(screen.getByText(esperado)).toBeInTheDocument();
    expect(screen.getByText(dataLocal('2026-01-02T03:04:00Z'))).toBeInTheDocument();
  });

  it('autor com nome mostra nome e e-mail', async () => {
    abrir(auditoriaApi([registro()]));
    await screen.findByRole('table');

    const linha = linhaDe('Maria Souza');
    expect(within(linha).getByText('maria.souza@example.com')).toBeInTheDocument();
  });

  it('sem autor (userId nulo) = "Sistema", sem e-mail', async () => {
    abrir(auditoriaApi([DO_SISTEMA]));
    await screen.findByRole('table');

    const linha = linhaDe('Sistema');
    expect(within(linha).queryByText(/@/)).not.toBeInTheDocument();
    expect(within(linha).getByText('Dados da empresa atualizados')).toBeInTheDocument();
  });

  it('userId com usuarioNome nulo = "Usuário removido"', async () => {
    abrir(auditoriaApi([DE_REMOVIDO]));
    await screen.findByRole('table');

    const linha = linhaDe('Usuário removido');
    expect(within(linha).queryByText('Sistema')).not.toBeInTheDocument();
    expect(within(linha).getByText('Medição aprovada')).toBeInTheDocument();
  });

  it('ação e entidade em português (e a entidade da mesma linha)', async () => {
    abrir(auditoriaApi([registro({ acao: 'pagamento_registrado', entidade: 'pagamento' })]));
    await screen.findByRole('table');

    const linha = linhaDe('Pagamento registrado');
    expect(within(linha).getByText('Pagamento')).toBeInTheDocument();
    expect(within(linha).queryByText('pagamento_registrado')).not.toBeInTheDocument();
  });

  it('ação e entidade desconhecidas aparecem como o código cru', async () => {
    abrir(auditoriaApi([registro({ acao: 'backup_executado', entidade: 'rotina_desconhecida' })]));
    await screen.findByRole('table');

    const linha = linhaDe('backup_executado');
    expect(within(linha).getByText('rotina_desconhecida')).toBeInTheDocument();
  });

  it.each(['constructor', '__proto__', 'toString'])(
    'ação/entidade "%s" não herda do protótipo: aparece o código cru',
    async (codigo) => {
      abrir(auditoriaApi([registro({ acao: codigo, entidade: codigo })]));
      await screen.findByRole('table');

      const linha = screen.getAllByRole('row')[1]!;
      expect(within(linha).getAllByText(codigo)).toHaveLength(2);
      expect(linha.textContent).not.toMatch(/function|\[object/);
    },
  );

  it('entidadeId nulo não quebra a lista', async () => {
    abrir(auditoriaApi([DO_SISTEMA]));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(2);
  });

  it('nome e e-mail longos têm title com o texto inteiro (truncados na tela)', async () => {
    const nome = 'Roberto Carlos Fernandes de Albuquerque e Vasconcelos Neto Filho Segundo';
    const email =
      'roberto.carlos.fernandes.de.albuquerque.vasconcelos.neto.filho@construtora-exemplo-muito-longa.example.com';
    abrir(auditoriaApi([registro({ usuarioNome: nome, usuarioEmail: email })]));
    await screen.findByRole('table');

    expect(screen.getByTitle(nome)).toHaveTextContent(nome);
    expect(screen.getByTitle(email)).toHaveTextContent(email);
  });

  it('texto com tags na ação/autor aparece como texto, sem criar elementos', async () => {
    const { container } = abrir(
      auditoriaApi([registro({ usuarioNome: '<img src=x onerror=alert(1)>', acao: '<script>x</script>' })]),
    );
    await screen.findByRole('table');

    expect(screen.getAllByText('<img src=x onerror=alert(1)>').length).toBeGreaterThan(0);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });

  it('cada linha tem um botão "Ver detalhes" com nome acessível único (ação + data)', async () => {
    abrir(auditoriaApi(gerar(3)));
    const tabela = await screen.findByRole('table');

    const botoes = within(tabela).getAllByRole('button', { name: /^Ver detalhes: / });
    expect(botoes).toHaveLength(3);
    expect(new Set(botoes.map((b) => b.getAttribute('aria-label'))).size).toBe(3);
  });
});

describe('Histórico - a listagem não escreve nada', () => {
  it('só faz GET /auditoria e GET /auditoria/opcoes', async () => {
    const api = auditoriaApi(gerar(2));
    abrir(api);
    await screen.findByRole('table');
    await waitFor(() => expect(api.opcoesChamadas).toBe(1));

    expect(api.escritas).toEqual([]);
    expect(api.caminhos.every((c) => c.startsWith('/auditoria'))).toBe(true);
  });
});
