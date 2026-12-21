import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { AURORA, erro500, HORIZONTE, obrasApi } from '@/test/obrasAdmin';

/** Registra toda requisição da página, para provar o que o cliente NÃO chama. */
let chamadas: string[] = [];
const registrar = ({ request }: { request: Request }) => {
  chamadas.push(`${request.method} ${new URL(request.url).pathname}`);
};
beforeEach(() => {
  chamadas = [];
  server.events.on('request:start', registrar);
});
afterEach(() => {
  server.events.removeListener('request:start', registrar);
});

const semSino = () => chamadas.filter((c) => c !== 'GET /notificacoes/minhas');

describe('Obras admin - o cliente (somente leitura, regra 6 do CLAUDE.md)', () => {
  it('no hub do cliente não há "Nova obra" nem "Editar", e nenhum diálogo ou formulário é montado', async () => {
    server.use(...obrasApi([AURORA, HORIZONTE]).handlers);
    renderApp('/cliente', 'Client');

    await screen.findByRole('heading', { name: 'Residencial Aurora' });
    expect(screen.getByRole('heading', { name: 'Edifício Horizonte' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nova obra/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Nova obra|Editar obra|Salvar alterações|Criar obra/)).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.querySelector('form')).toBeNull();
  });

  it('a única chamada do hub do cliente é GET /obras: nenhuma escrita, nenhum outro endpoint de obras', async () => {
    const api = obrasApi([AURORA]);
    server.use(...api.handlers);
    renderApp('/cliente', 'Client');

    await screen.findByRole('heading', { name: 'Residencial Aurora' });
    expect(semSino()).toEqual(['GET /obras']);
    expect(api.posts).toHaveLength(0);
    expect(api.puts).toHaveLength(0);
  });

  it('o teclado também não alcança nenhuma ação de escrita (Tab por toda a página)', async () => {
    server.use(...obrasApi([AURORA]).handlers);
    const u = userEvent.setup();
    renderApp('/cliente', 'Client');
    await screen.findByRole('heading', { name: 'Residencial Aurora' });

    const nomes = new Set<string>();
    for (let i = 0; i < 25; i++) {
      await u.tab();
      const ativo = document.activeElement;
      if (ativo && ativo !== document.body) nomes.add(ativo.getAttribute('aria-label') ?? ativo.textContent ?? '');
    }

    expect(nomes.size).toBeGreaterThan(0);
    for (const nome of nomes) expect(nome).not.toMatch(/Nova obra|Editar/);
  });

  it('cliente sem obra vinculada vê a mensagem de vazio e continua sem ação alguma', async () => {
    server.use(...obrasApi([]).handlers);
    renderApp('/cliente', 'Client');

    expect(await screen.findByText(/Nenhuma obra vinculada/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nova obra/ })).not.toBeInTheDocument();
  });

  it('o cliente na URL /admin é barrado: "Sem permissão", sem hub, sem botões e sem nenhuma chamada', async () => {
    const api = obrasApi([AURORA]);
    server.use(...api.handlers);
    renderApp('/admin', 'Client');

    expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nova obra|Editar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Residencial Aurora' })).not.toBeInTheDocument();
    expect(semSino()).toEqual([]);
    expect(api.gets).toBe(0);
  });

  it('deslogado em /admin vai ao login, sem chamar a API de obras', async () => {
    server.use(...obrasApi([AURORA]).handlers);
    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(semSino()).toEqual([]);
  });
});

describe('Obras admin - Admin e Master na outra direção', () => {
  it.each(['Admin', 'Master'] as const)(
    '%s não entra na rota do cliente e nada de obras é chamado ali',
    async (role) => {
      const api = obrasApi([AURORA]);
      server.use(...api.handlers);
      renderApp('/cliente', role);

      expect(await screen.findByRole('heading', { name: 'Sem permissão' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Suas obras' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Residencial Aurora' })).not.toBeInTheDocument();
      expect(api.gets).toBe(0);
    },
  );
});

describe('Obras admin - os quatro estados do hub mantêm "Nova obra" para Admin e Master', () => {
  it.each(['Admin', 'Master'] as const)('%s: vazio mostra a mensagem e a ação "Nova obra"', async (role) => {
    server.use(...obrasApi([]).handlers);
    renderApp('/admin', role);

    expect(await screen.findByText('Nenhuma obra cadastrada ainda.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova obra' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
  });

  it('vazio: criar a primeira obra a lista na tela', async () => {
    const api = obrasApi([]);
    server.use(...api.handlers);
    const u = userEvent.setup();
    renderApp('/admin', 'Admin');

    await screen.findByText('Nenhuma obra cadastrada ainda.');
    await u.click(screen.getByRole('button', { name: 'Nova obra' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova obra' });
    await u.type(within(dialog).getByLabelText('Nome'), 'Primeira Obra');
    await u.type(within(dialog).getByLabelText('Valor contratado (R$)'), '250000');
    await u.click(within(dialog).getByRole('button', { name: 'Criar obra' }));

    expect(await screen.findByRole('heading', { name: 'Primeira Obra' })).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma obra cadastrada ainda.')).not.toBeInTheDocument();
    expect(api.posts).toHaveLength(1);
  });

  it('carregando: a ação "Nova obra" já existe e não há "Editar" ainda', async () => {
    let liberar: () => void = () => undefined;
    const aberta = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    server.use(
      http.get(`${API}/obras`, async () => {
        await aberta;
        return HttpResponse.json({ totalItems: 1, pageIndex: 0, pageSize: 50, items: [AURORA] });
      }),
    );
    renderApp('/admin', 'Admin');

    expect(screen.getByRole('status')).toHaveTextContent('Carregando obras');
    expect(screen.getByRole('button', { name: 'Nova obra' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();

    liberar();
    expect(await screen.findByRole('heading', { name: 'Residencial Aurora' })).toBeInTheDocument();
  });

  it('erro 500 do hub: requestId na tela, "Tentar novamente" e "Nova obra" disponível', async () => {
    let n = 0;
    server.use(
      http.get(`${API}/obras`, () => {
        n += 1;
        return n === 1
          ? erro500('req-hub-obras')
          : HttpResponse.json({ totalItems: 1, pageIndex: 0, pageSize: 50, items: [AURORA] });
      }),
    );
    const u = userEvent.setup();
    renderApp('/admin', 'Admin');

    expect(await screen.findByRole('alert')).toHaveTextContent('req-hub-obras');
    expect(screen.getByRole('button', { name: 'Nova obra' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('heading', { name: 'Residencial Aurora' })).toBeInTheDocument();
  });
});

describe('Obras admin - o código de escrita não chega à visão do cliente (varredura estática)', () => {
  const fontes = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
  const producao = Object.entries(fontes).filter(([caminho]) => !/\.test\.tsx?$|\/test\//.test(caminho));
  const quemContem = (padrao: RegExp) =>
    producao
      .filter(([, texto]) => padrao.test(texto))
      .map(([caminho]) => caminho.replace('/src/', ''))
      .sort();

  it('a varredura enxerga o código de produção (não está vazia)', () => {
    expect(producao.length).toBeGreaterThan(100);
    expect(quemContem(/ObraDialog/)).toContain('modules/obras/components/ObraDialog.tsx');
  });

  it('só o hub admin importa ObraDialog; só o diálogo importa ObraForm; só AppRoutes importa ObraHubAdminPage', () => {
    expect(quemContem(/from\s+['"][^'"]*\/ObraDialog['"]/)).toEqual(['modules/obras/pages/ObraHubAdminPage.tsx']);
    expect(quemContem(/from\s+['"][^'"]*\/ObraForm['"]/)).toEqual(['modules/obras/components/ObraDialog.tsx']);
    expect(quemContem(/from\s+['"][^'"]*\/ObraHubAdminPage['"]/)).toEqual(['routes/AppRoutes.tsx']);
    expect(quemContem(/from\s+['"][^'"]*\/obraForm['"]/)).toEqual(['modules/obras/components/ObraForm.tsx']);
  });

  it('no AppRoutes, o hub admin só existe dentro da guarda ADMIN_ROLES; o bloco do cliente usa o ObraHubPage puro', () => {
    const rotas = fontes['/src/routes/AppRoutes.tsx'] ?? '';
    const inicioCliente = rotas.indexOf('allow={CLIENT_ROLES}');
    const inicioAdmin = rotas.indexOf('allow={ADMIN_ROLES}');
    expect(inicioCliente).toBeGreaterThan(-1);
    expect(inicioAdmin).toBeGreaterThan(inicioCliente);
    const blocoCliente = rotas.slice(inicioCliente, inicioAdmin);
    expect(blocoCliente).toContain('<ObraHubPage');
    expect(blocoCliente).not.toMatch(/ObraHubAdminPage|ObraDialog|ObraForm/);
    expect(rotas.slice(inicioAdmin)).toContain('<ObraHubAdminPage');
  });

  it('o ObraHubPage compartilhado não importa nenhum código de escrita (hooks de mutação, api de escrita, diálogo)', () => {
    const hub = fontes['/src/modules/obras/pages/ObraHubPage.tsx'] ?? '';
    expect(hub).not.toMatch(/useCriarObra|useAtualizarObra|createObra|updateObra|ObraDialog|ObraForm|useMutation/);
    const card = fontes['/src/modules/obras/components/ObraCard.tsx'] ?? '';
    expect(card).not.toMatch(/useCriarObra|useAtualizarObra|createObra|updateObra|ObraDialog|ObraForm|useMutation/);
  });

  it('os hooks e funções de escrita de obras só são usados pelo formulário (e definidos em hooks.ts/api.ts)', () => {
    expect(quemContem(/\b(useCriarObra|useAtualizarObra)\b/)).toEqual([
      'modules/obras/components/ObraForm.tsx',
      'modules/obras/hooks.ts',
    ]);
    expect(quemContem(/\b(createObra|updateObra)\b/)).toEqual(['modules/obras/api.ts', 'modules/obras/hooks.ts']);
  });

  it('nenhum arquivo além de obras/api.ts chama POST ou PUT em /obras', () => {
    const escrita = /apiRequest[^)]*['"`]\/obras(?:\/\$\{[^}]+\})?['"`][^)]*method:\s*'(?:POST|PUT)'/;
    expect(quemContem(escrita)).toEqual(['modules/obras/api.ts']);
  });
});
