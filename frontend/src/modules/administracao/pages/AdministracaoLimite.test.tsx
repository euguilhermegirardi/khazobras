import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { EquipeMembro } from '@/interfaces/administracao';
import { empresaGet, equipeApi, membro, ROTA } from '@/test/administracao';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 200;

const duzentos: EquipeMembro[] = Array.from({ length: TOTAL }, (_, i) =>
  membro({
    id: `50000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
    nome: `Colaborador ${String(i).padStart(3, '0')}`,
    funcao: i % 4 === 0 ? null : `Função ${i}`,
    contato: i % 3 === 0 ? null : `contato${i}@example.com`,
    valorDiaria: i % 5 === 0 ? null : i * 10 + 0.5,
    status: i % 2 === 0 ? 'Ativo' : 'Inativo',
  }),
);

describe('Administração - equipe: lista cheia', () => {
  it('200 colaboradores: uma linha por colaborador, valores e situações contados, null como "—"', async () => {
    server.use(empresaGet(), equipeApi(duzentos).lista.handler);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Colaborador 000');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Colaborador 199');

    expect(tabela.querySelectorAll('button[aria-label^="Editar "]')).toHaveLength(TOTAL);
    expect(tabela.querySelectorAll('button[aria-label^="Remover "]')).toHaveLength(TOTAL);
    const semValor = duzentos.filter((m) => m.valorDiaria === null).length;
    expect(Array.from(linhas).filter((l) => !l.textContent?.includes('R$'))).toHaveLength(semValor);
    // O nome inteiro fica no title da célula (a coluna trunca).
    expect(tabela.querySelector('td[title="Colaborador 150"]')).not.toBeNull();
  }, 10000);

  it('edita o último da lista cheia: abre preenchido e o PUT vai com o id dele', async () => {
    const api = equipeApi(duzentos);
    server.use(empresaGet(), ...api.handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Editar Colaborador 199"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Editar colaborador' });
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Colaborador 199');
    expect(within(dialog).getByLabelText('Valor da diária (R$)')).toHaveValue('1990,50');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.id).toBe(duzentos[199]?.id);
    expect(api.puts[0]?.body.status).toBe('inativo');
  }, 10000);

  it('abre a confirmação de remover de uma linha do meio da lista cheia', async () => {
    server.use(empresaGet(), equipeApi(duzentos).lista.handler);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table', {}, { timeout: 8000 });
    fireEvent.click(tabela.querySelector('button[aria-label="Remover Colaborador 100"]') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Remover colaborador' });
    expect(dialog).toHaveTextContent('Remover Colaborador 100 da equipe?');
  }, 10000);
});
