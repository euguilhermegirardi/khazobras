import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/helpers';
import { destinatario, destinatariosApi, envioApi, ROTA } from '@/test/notificarCliente';
import { server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 200;
const duzentos = Array.from({ length: TOTAL }, (_, i) => destinatario(i, `Cliente ${i}`));

describe('Notificar cliente: lista longa de destinatários', () => {
  it('200 destinatários: um item por nome, na ordem do servidor, e a confirmação cita 200 clientes', async () => {
    server.use(destinatariosApi(duzentos).handler);
    renderApp(ROTA, 'Admin');

    const lista = await screen.findByRole('list', { name: 'Clientes que vão receber o aviso' }, { timeout: 8000 });
    const itens = lista.querySelectorAll('li');
    expect(itens).toHaveLength(TOTAL);
    expect(itens[0]?.textContent).toBe('Cliente 0');
    expect(itens[TOTAL - 1]?.textContent).toBe('Cliente 199');

    fireEvent.click(document.getElementById('modulo-dashboard') as HTMLElement);
    const botao = await screen.findByRole('button', { name: 'Notificar cliente' });
    await waitFor(() => expect(botao).toBeEnabled());
    fireEvent.click(botao);

    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    expect(within(dialog).getByText('Avisar 200 clientes sobre: Dashboard?')).toBeInTheDocument();
  }, 10000);

  it('200 destinatários: o envio cria um único POST e o alerta usa o número devolvido pelo servidor', async () => {
    const envio = envioApi(TOTAL);
    server.use(destinatariosApi(duzentos).handler, envio.handler);
    renderApp(ROTA, 'Master');

    await screen.findByRole('list', { name: 'Clientes que vão receber o aviso' }, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Marcar todos' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Notificar cliente' }));

    const dialog = await screen.findByRole('dialog', { name: 'Notificar cliente' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));

    expect(await screen.findByText('Aviso enviado a 200 clientes.')).toBeInTheDocument();
    expect(envio.corpos).toEqual([
      {
        modulos: [
          'dashboard',
          'cronograma',
          'fechamento',
          'financeiro',
          'contratos',
          'relatorio-fotografico',
          'relatorio-mensal',
          'projetos',
        ],
      },
    ]);
  }, 10000);
});
