import { http, HttpResponse } from 'msw';
import type { CurvaSPonto, CurvaSResponse } from '@/interfaces/curvaS';
import { API } from './server';

/** Dados e handlers da Curva S (Admin/Master). Formato real do backend (backend/docs/API.md > Módulo Curva S). */
export const OBRA_ID_CURVA = '770e8400-e29b-41d4-a716-446655440000';
export const ROTA_CRONOGRAMA_ADMIN = `/admin/obras/${OBRA_ID_CURVA}/cronograma`;
export const ROTA_CRONOGRAMA_CLIENTE = `/cliente/obras/${OBRA_ID_CURVA}/cronograma`;

export const ROTULO_FORMULAS =
  'Fórmulas provisórias: o realizado ao longo do tempo é uma estimativa feita a partir das datas reais e do percentual atual.';

export const pontosCurva = (): CurvaSPonto[] => [
  { data: '2026-02-01', planejado: 0, real: 0 },
  { data: '2026-03-01', planejado: 26.7, real: 23.1 },
  { data: '2026-10-01', planejado: 40, real: 40 },
  { data: '2026-10-20', planejado: 50, real: 70 },
  { data: '2026-11-01', planejado: 100, real: null },
];

export const curvaS = (over: Partial<CurvaSResponse> = {}): CurvaSResponse => ({
  obraId: OBRA_ID_CURVA,
  hoje: '2026-10-20',
  avancoPlanejado: 50,
  avancoReal: 70,
  desvioPontos: 20,
  etapasSemDatas: 0,
  avisos: [],
  formulasProvisorias: true,
  rotuloFormulas: ROTULO_FORMULAS,
  truncado: false,
  pontos: pontosCurva(),
  ...over,
});

/** Obra sem etapas (ou sem datas): 200 com tudo nulo e `pontos: []`. */
export const curvaSVazia = (): CurvaSResponse =>
  curvaS({ avancoPlanejado: null, avancoReal: null, desvioPontos: null, pontos: [] });

/** Handler da Curva S; guarda o Authorization de cada chamada. */
export function curvaSApi(resposta: CurvaSResponse = curvaS()) {
  const api = {
    autorizacoes: [] as string[],
    get chamadas() {
      return api.autorizacoes.length;
    },
    handlers: [
      http.get(`${API}/obras/:obraId/curva-s`, ({ request }) => {
        api.autorizacoes.push(request.headers.get('authorization') ?? '');
        return HttpResponse.json(resposta);
      }),
    ],
  };
  return api;
}
