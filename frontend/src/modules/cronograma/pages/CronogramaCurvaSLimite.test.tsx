import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CurvaSPonto } from '@/interfaces/curvaS';
import { curvaS, curvaSApi, OBRA_ID_CURVA, ROTA_CRONOGRAMA_ADMIN } from '@/test/curvaS';
import { renderApp } from '@/test/helpers';
import { API, server } from '@/test/server';
import { http, HttpResponse } from 'msw';

vi.mock('lucide-react', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const Stub = () => null;
  return new Proxy(original, {
    get: (alvo, chave) => (typeof chave === 'string' && /^[A-Z]/.test(chave) ? Stub : alvo[chave as string]),
  });
});

const TOTAL = 120;

/** 120 pontos (teto do backend): um por mês a partir de 2026-01, dia 1; real nulo depois do ponto 60. */
const pontos = (): CurvaSPonto[] =>
  Array.from({ length: TOTAL }, (_, i) => {
    const ano = 2026 + Math.floor(i / 12);
    const mes = String((i % 12) + 1).padStart(2, '0');
    return {
      data: `${ano}-${mes}-01`,
      planejado: Math.round(((i + 1) / TOTAL) * 1000) / 10,
      real: i < 60 ? Math.round((i / TOTAL) * 1000) / 10 : null,
    };
  });

describe('Curva S: série cheia', () => {
  it('120 pontos (teto do backend, truncado): aviso, gráfico e uma linha de tabela por ponto', async () => {
    server.use(
      ...curvaSApi(curvaS({ pontos: pontos(), truncado: true, hoje: '2030-12-01' })).handlers,
      http.get(`${API}/obras/${OBRA_ID_CURVA}/etapas`, () =>
        HttpResponse.json([
          {
            id: 'e1',
            obraId: OBRA_ID_CURVA,
            nome: 'Fundação',
            ordem: 1,
            percentualPeso: 10,
            dataInicioPrevista: '2026-02-01',
            dataFimPrevista: '2035-12-01',
            dataInicioReal: null,
            dataFimReal: null,
            status: 'em_andamento',
            percentualConcluido: 40,
            createdAt: '2026-01-10T12:00:00Z',
          },
        ]),
      ),
    );
    renderApp(ROTA_CRONOGRAMA_ADMIN, 'Admin');

    expect(
      await screen.findByText(/A curva foi cortada no limite de 120 pontos/, {}, { timeout: 8000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Curva S, de Jan\/26 a Dez\/35/ })).toBeInTheDocument();

    await userEvent.setup({ pointerEventsCheck: 0, delay: null }).click(screen.getByRole('tab', { name: 'Tabela' }));
    const tabela = await screen.findByRole('table', { name: 'Avanço planejado e real estimado por data' });
    const linhas = tabela.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(TOTAL);
    expect(linhas[0]?.textContent).toContain('Jan/26');
    expect(linhas[TOTAL - 1]?.textContent).toContain('Dez/35');
    expect(linhas[TOTAL - 1]?.textContent).toContain('100,0%');
    expect(within(linhas[TOTAL - 1] as HTMLElement).getAllByText('n/d')).toHaveLength(1);
  }, 10000);
});
