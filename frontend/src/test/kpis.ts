import { http, HttpResponse } from 'msw';
import type { KpisMes, KpisResponse } from '@/interfaces/kpis';
import { API } from './server';

/** Dados e handlers dos KPIs da obra (Admin/Master). Formato real do backend (backend/docs/API.md). */
export const OBRA_ID = '770e8400-e29b-41d4-a716-446655440000';
export const ROTA_KPIS = `/admin/obras/${OBRA_ID}/kpis`;
export const ROTULO_FORMULAS = 'Fórmulas provisórias: SPI e CPI ainda não foram confirmados com o engenheiro.';

export const mesKpis = (over: Partial<KpisMes> = {}): KpisMes => ({
  mes: '2026-08-01',
  avancoPlanejado: 40,
  avancoReal: 36,
  spi: 0.9,
  custoRealAcumulado: 30000,
  valorAgregado: 36000,
  cpi: 1.2,
  ...over,
});

export const kpis = (over: Partial<KpisResponse> = {}): KpisResponse => ({
  obraId: OBRA_ID,
  hoje: '2026-10-20',
  prazo: {
    avancoPlanejado: 60,
    avancoReal: 54,
    spi: 0.9,
    desvioPontos: -6,
    inicioPrevisto: '2026-01-05',
    fimPrevisto: '2027-01-29',
    fimProjetado: '2027-03-10',
    desvioPrazoDias: 40,
  },
  custo: {
    valorContratado: 100000,
    valorAgregado: 54000,
    custoReal: 60000,
    cpi: 0.9,
    desvioCusto: 6000,
  },
  serieMensal: [
    mesKpis({ mes: '2026-08-01' }),
    mesKpis({ mes: '2026-09-01', avancoPlanejado: 50, avancoReal: 47, spi: 0.94, valorAgregado: 47000, cpi: 1 }),
    mesKpis({ mes: '2026-10-01', avancoPlanejado: 58, avancoReal: 52, spi: null, valorAgregado: 52000, cpi: 0.93 }),
    mesKpis({
      mes: '2026-10-20',
      avancoPlanejado: 60,
      avancoReal: 54,
      spi: 0.9,
      custoRealAcumulado: 60000,
      valorAgregado: 54000,
      cpi: 0.9,
    }),
    mesKpis({
      mes: '2026-11-01',
      avancoPlanejado: null,
      avancoReal: null,
      spi: null,
      custoRealAcumulado: 60000,
      valorAgregado: null,
      cpi: null,
    }),
  ],
  truncado: false,
  limiteMeses: 120,
  avisos: [],
  formulasProvisorias: true,
  rotuloFormulas: ROTULO_FORMULAS,
  ...over,
});

/** Obra sem etapas: série vazia, SPI/CPI nulos. */
export const kpisVazio = (): KpisResponse =>
  kpis({
    prazo: {
      avancoPlanejado: 0,
      avancoReal: 0,
      spi: null,
      desvioPontos: 0,
      inicioPrevisto: null,
      fimPrevisto: null,
      fimProjetado: null,
      desvioPrazoDias: null,
    },
    custo: { valorContratado: 0, valorAgregado: 0, custoReal: 0, cpi: null, desvioCusto: 0 },
    serieMensal: [],
  });

/** Handler dos KPIs da obra; guarda o Authorization de cada chamada. */
export function kpisApi(resposta: KpisResponse = kpis()) {
  const api = {
    autorizacoes: [] as string[],
    get chamadas() {
      return api.autorizacoes.length;
    },
    handlers: [
      http.get(`${API}/obras/:obraId/kpis`, ({ request }) => {
        api.autorizacoes.push(request.headers.get('authorization') ?? '');
        return HttpResponse.json(resposta);
      }),
    ],
  };
  return api;
}
