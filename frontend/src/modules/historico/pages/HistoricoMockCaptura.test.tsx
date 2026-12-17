import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { RegistroAuditoria } from '@/interfaces/auditoria';
import mockBruto from '../../../../e2e/mocks/historico.json?raw';
import { auditoriaApi, ROTA } from '@/test/auditoria';
import { renderApp } from '@/test/helpers';
import { server } from '@/test/server';

// O mock de captura (frontend/e2e/mocks/historico.json) alimenta o design-reviewer: precisa manter a forma
// do backend e os dois registros de detalhes extremos que provam o layout do diálogo.

interface MockHistorico {
  'GET /auditoria': { totalItems: number; pageIndex: number; pageSize: number; items: RegistroAuditoria[] };
}

const mock = JSON.parse(mockBruto) as MockHistorico;
const lista = mock['GET /auditoria'];

const indiceDe = (acao: string) => {
  const i = lista.items.findIndex((r) => r.acao === acao);
  expect(i).toBeGreaterThanOrEqual(0);
  return i;
};

const abrir = async (indice: number) => {
  server.use(...auditoriaApi(lista.items).handlers);
  renderApp(ROTA, 'Master');
  await screen.findByRole('table');
  await userEvent.click(screen.getAllByRole('button', { name: /^Ver detalhes: / })[indice]!);
  return screen.findByRole('dialog', { name: 'Detalhes do registro' });
};

const chaveLonga = (detalhes: unknown): string | undefined =>
  Object.keys(detalhes as Record<string, unknown>).find((k) => k.length >= 60 && !/\s/.test(k));

describe('mock de captura historico.json', () => {
  it('mantém 15 registros na página e total 47, no envelope do backend', () => {
    expect(lista.items).toHaveLength(15);
    expect(lista.totalItems).toBe(47);
    expect(lista.pageIndex).toBe(0);
    expect(lista.pageSize).toBe(20);
  });

  it('relatorio_mensal_publicado: detalhes profundos viram "Conteúdo omitido" no diálogo', async () => {
    const dialogo = await abrir(indiceDe('relatorio_mensal_publicado'));

    expect(within(dialogo).getAllByText('Conteúdo omitido (muito aninhado)').length).toBeGreaterThanOrEqual(1);
    expect(dialogo.textContent).not.toContain('alem do limite');
    expect(within(dialogo).getByText('primeiro valor')).toBeInTheDocument();
  });

  it('fornecedor_desativado: chave de 60+ caracteres sem espaço aparece inteira, em <dt> que quebra linha', async () => {
    const registro = lista.items[indiceDe('fornecedor_desativado')]!;
    const chave = chaveLonga(registro.detalhes);
    expect(chave).toBeDefined();
    expect(chave!.length).toBeGreaterThanOrEqual(60);

    const dialogo = await abrir(indiceDe('fornecedor_desativado'));

    const rotulo = within(dialogo).getByText(chave!);
    expect(rotulo.tagName).toBe('DT');
    expect(rotulo).toHaveClass('min-w-0');
    expect(rotulo).toHaveClass('break-words');
    const grupo = (registro.detalhes as Record<string, Record<string, string>>)['grupo']!;
    const chaveAninhada = Object.keys(grupo)[0]!;
    const aninhado = within(dialogo).getByText(chaveAninhada);
    expect(aninhado).toHaveClass('min-w-0');
    expect(aninhado).toHaveClass('break-words');
  });
});
