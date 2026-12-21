import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dashboardAdmin, dashboardAdminApi, OBRA_ID, ROTA_DASHBOARD } from '@/test/dashboardAdmin';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';

const URL_PDF = `${API}/obras/${OBRA_ID}/relatorio-consolidado`;
const NOME_NO_CABECALHO = 'relatorio-consolidado-residencial-aurora-2026-12-21.pdf';
const BOTAO = 'Gerar relatório consolidado (PDF)';
const PDF = Uint8Array.from([37, 80, 68, 70]);

interface Chamadas {
  autorizacoes: string[];
  abortadas: number;
}

/** Handler do PDF. `gate` segura a resposta até `liberar()`; `resposta` troca o corpo (erros). */
const handlerPdf = (
  chamadas: Chamadas,
  opts: { cabecalho?: string | null; resposta?: () => Response; gate?: Promise<void> } = {},
) =>
  http.get(URL_PDF, async ({ request }) => {
    chamadas.autorizacoes.push(request.headers.get('authorization') ?? '');
    request.signal.addEventListener('abort', () => (chamadas.abortadas += 1));
    if (opts.gate) await opts.gate;
    if (opts.resposta) return opts.resposta();
    const headers: Record<string, string> = { 'Content-Type': 'application/pdf' };
    if (opts.cabecalho !== null) {
      headers['Content-Disposition'] = `attachment; filename="${opts.cabecalho ?? NOME_NO_CABECALHO}"`;
    }
    return new HttpResponse(PDF, { headers });
  });

const comGate = () => {
  let liberar = () => {};
  const gate = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  return { gate, liberar };
};

const erro =
  (status: number, body: object, headers: Record<string, string> = {}) =>
  () =>
    HttpResponse.json(body, { status, headers });

const createObjectURL = vi.fn();
const revokeObjectURL = vi.fn();
let downloads: string[] = [];

const abrirDashboard = async (role: 'Admin' | 'Master' = 'Admin') => {
  server.use(...dashboardAdminApi().handlers);
  renderApp(ROTA_DASHBOARD, role);
  await screen.findByRole('heading', { level: 1, name: 'Residencial Aurora' });
};

const abrirDialogo = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: BOTAO }));
  return screen.findByRole('dialog', { name: 'Relatório consolidado' });
};

beforeEach(() => {
  createObjectURL.mockReset();
  createObjectURL.mockImplementation(() => 'blob:http://localhost/pdf-1');
  revokeObjectURL.mockReset();
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true, writable: true });
  downloads = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Relatório consolidado - quem vê o botão', () => {
  it.each(['Admin', 'Master'] as const)('%s vê o botão no cabeçalho do dashboard da obra', async (role) => {
    await abrirDashboard(role);

    expect(await screen.findByRole('button', { name: BOTAO })).toBeEnabled();
  });

  it('Cliente é barrado, não vê o botão e nenhuma chamada ao PDF é feita', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    server.use(...dashboardAdminApi().handlers, handlerPdf(chamadas));
    renderApp(ROTA_DASHBOARD, 'Client');

    await screen.findByRole('heading', { name: 'Sem permissão' });
    expect(screen.queryByRole('button', { name: BOTAO })).not.toBeInTheDocument();
    expect(chamadas.autorizacoes).toEqual([]);
  });

  it('obra sem permissão (dashboard 403): a tela mostra o erro e não oferece o botão', async () => {
    server.use(http.get(`${API}/obras/:obraId/dashboard-admin`, () => new HttpResponse(null, { status: 403 })));
    renderApp(ROTA_DASHBOARD, 'Admin');

    await screen.findByText('Você não tem permissão para esta ação.');
    expect(screen.queryByRole('button', { name: BOTAO })).not.toBeInTheDocument();
  });
});

describe('Relatório consolidado - confirmação', () => {
  it('o clique abre a confirmação em linguagem simples, sem chamar a API', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    server.use(handlerPdf(chamadas));
    const user = userEvent.setup();
    await abrirDashboard();

    const dialogo = await abrirDialogo(user);

    expect(dialogo).toHaveTextContent('Gera um PDF com o resumo da obra');
    expect(dialogo).toHaveTextContent('Pode levar até um minuto.');
    expect(within(dialogo).getByRole('button', { name: 'Gerar PDF' })).toBeEnabled();
    expect(chamadas.autorizacoes).toEqual([]);
  });

  it('Cancelar fecha, não chama a API e devolve o foco ao botão', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    server.use(handlerPdf(chamadas));
    const user = userEvent.setup();
    await abrirDashboard();
    const dialogo = await abrirDialogo(user);

    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: BOTAO })).toHaveFocus());
    expect(chamadas.autorizacoes).toEqual([]);
  });
});

describe('Relatório consolidado - geração', () => {
  it('chama a API uma vez com Bearer (duplo clique não duplica), mostra "gerando" e depois o sucesso com o download', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    const { gate, liberar } = comGate();
    server.use(handlerPdf(chamadas, { gate }));
    const user = userEvent.setup();
    await abrirDashboard();
    const dialogo = await abrirDialogo(user);

    const gerar = within(dialogo).getByRole('button', { name: 'Gerar PDF' });
    await user.dblClick(gerar);

    expect(await within(dialogo).findByText('Gerando o PDF... isso pode levar até um minuto')).toBeInTheDocument();
    expect(dialogo).toHaveAttribute('aria-busy', 'true');
    expect(within(dialogo).getByRole('button', { name: 'Gerando…' })).toBeDisabled();
    expect(downloads).toEqual([]);

    liberar();

    expect(await within(dialogo).findByText('PDF gerado e baixado.')).toBeInTheDocument();
    expect(within(dialogo).getByRole('button', { name: 'Gerar de novo' })).toBeEnabled();
    expect(within(dialogo).queryByText(/Gerando o PDF/)).not.toBeInTheDocument();
    expect(chamadas.autorizacoes).toEqual(['Bearer token-falso-de-teste']);
    expect(downloads).toEqual([NOME_NO_CABECALHO]);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/pdf-1'));
  });

  it('sem Content-Disposition usa o nome padrão relatorio-consolidado.pdf', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    server.use(handlerPdf(chamadas, { cabecalho: null }));
    const user = userEvent.setup();
    await abrirDashboard();
    const dialogo = await abrirDialogo(user);

    await user.click(within(dialogo).getByRole('button', { name: 'Gerar PDF' }));

    await within(dialogo).findByText('PDF gerado e baixado.');
    expect(downloads).toEqual(['relatorio-consolidado.pdf']);
  });

  it('"Gerar de novo" baixa outra vez', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    server.use(handlerPdf(chamadas));
    const user = userEvent.setup();
    await abrirDashboard();
    const dialogo = await abrirDialogo(user);
    await user.click(within(dialogo).getByRole('button', { name: 'Gerar PDF' }));
    await within(dialogo).findByText('PDF gerado e baixado.');

    await user.click(within(dialogo).getByRole('button', { name: 'Gerar de novo' }));

    await waitFor(() => expect(downloads).toHaveLength(2));
    expect(chamadas.autorizacoes).toHaveLength(2);
  });

  it('Cancelar durante a geração aborta a requisição, fecha e não baixa nada', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    const { gate, liberar } = comGate();
    server.use(handlerPdf(chamadas, { gate }));
    const user = userEvent.setup();
    await abrirDashboard();
    const dialogo = await abrirDialogo(user);
    await user.click(within(dialogo).getByRole('button', { name: 'Gerar PDF' }));
    await within(dialogo).findByText(/Gerando o PDF/);

    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(chamadas.abortadas).toBe(1));
    liberar();
    expect(downloads).toEqual([]);
    expect(createObjectURL).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: BOTAO })).toHaveFocus());
  });

  it('Esc durante a geração também cancela; clicar fora não fecha o diálogo', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    const { gate, liberar } = comGate();
    server.use(handlerPdf(chamadas, { gate }));
    const user = userEvent.setup();
    await abrirDashboard();
    const dialogo = await abrirDialogo(user);
    await user.click(within(dialogo).getByRole('button', { name: 'Gerar PDF' }));
    await within(dialogo).findByText(/Gerando o PDF/);

    fireEvent.pointerDown(document.body);
    fireEvent.pointerUp(document.body);
    fireEvent.click(document.body);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(chamadas.abortadas).toBe(1));
    liberar();
    expect(downloads).toEqual([]);
  });
});

describe('Relatório consolidado - erros', () => {
  const gerarComErro = async (resposta: () => Response) => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    server.use(handlerPdf(chamadas, { resposta }));
    const user = userEvent.setup();
    await abrirDashboard();
    const dialogo = await abrirDialogo(user);
    await user.click(within(dialogo).getByRole('button', { name: 'Gerar PDF' }));
    return { user, dialogo, chamadas };
  };

  it('429: avisa que há outros relatórios sendo gerados e deixa tentar de novo', async () => {
    const { dialogo } = await gerarComErro(erro(429, { message: 'Muitas gerações.' }, { 'Retry-After': '10' }));

    await within(dialogo).findByText('Há outros relatórios sendo gerados agora. Tente de novo em alguns segundos.');
    expect(within(dialogo).getByRole('button', { name: 'Tentar novamente' })).toBeEnabled();
    expect(downloads).toEqual([]);
  });

  it('504: avisa que demorou mais que o esperado e deixa tentar de novo', async () => {
    const { dialogo } = await gerarComErro(erro(504, { message: 'Tempo esgotado.' }));

    await within(dialogo).findByText(
      'A geração demorou mais que o esperado. Tente de novo; se repetir, avise o suporte.',
    );
    expect(within(dialogo).getByRole('button', { name: 'Tentar novamente' })).toBeEnabled();
  });

  it('500: mostra o código para o suporte e "Tentar novamente", que gera de verdade na segunda vez', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    let tentativa = 0;
    server.use(
      handlerPdf(chamadas, {
        resposta: () => {
          tentativa += 1;
          if (tentativa === 1) return erro(500, { requestId: 'req-pdf-123', message: 'Erro interno.' })();
          return new HttpResponse(PDF, {
            headers: {
              'Content-Type': 'application/pdf',
              'Content-Disposition': `attachment; filename="${NOME_NO_CABECALHO}"`,
            },
          });
        },
      }),
    );
    const user = userEvent.setup();
    await abrirDashboard();
    const dialogo = await abrirDialogo(user);
    await user.click(within(dialogo).getByRole('button', { name: 'Gerar PDF' }));

    await within(dialogo).findByText('Código para o suporte: req-pdf-123');
    await user.click(within(dialogo).getByRole('button', { name: 'Tentar novamente' }));

    await within(dialogo).findByText('PDF gerado e baixado.');
    expect(within(dialogo).queryByText(/req-pdf-123/)).not.toBeInTheDocument();
    expect(downloads).toEqual([NOME_NO_CABECALHO]);
  });

  it('403: mensagem de permissão e sem "Tentar novamente"', async () => {
    const { dialogo } = await gerarComErro(() => new Response(null, { status: 403 }));

    await within(dialogo).findByText('Você não tem permissão para gerar o relatório desta obra.');
    expect(within(dialogo).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(within(dialogo).getAllByRole('button', { name: 'Fechar' })).toHaveLength(2); // rodapé e X
  });

  it('404: obra não encontrada e sem "Tentar novamente"', async () => {
    const { dialogo } = await gerarComErro(() => new Response(null, { status: 404 }));

    await within(dialogo).findByText('Obra não encontrada.');
    expect(within(dialogo).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });

  it('401: encerra a sessão e leva ao login', async () => {
    await gerarComErro(() => new Response(null, { status: 401 }));

    expect(await screen.findByRole('button', { name: /entrar/i })).toBeInTheDocument();
    expect(sessionStorage.length).toBe(0);
    expect(downloads).toEqual([]);
  });
});

describe('Relatório consolidado - o botão não vaza para outras telas', () => {
  it('o dashboard continua chamando só o endpoint do dashboard ao abrir (o PDF só sai depois da confirmação)', async () => {
    const chamadas: Chamadas = { autorizacoes: [], abortadas: 0 };
    server.use(
      handlerPdf(chamadas),
      http.get(`${API}/obras/:obraId/dashboard-admin`, () => HttpResponse.json(dashboardAdmin())),
    );
    renderApp(ROTA_DASHBOARD, 'Admin');

    await screen.findByRole('button', { name: BOTAO });
    expect(chamadas.autorizacoes).toEqual([]);
  });
});
