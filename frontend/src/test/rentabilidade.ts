import { http, HttpResponse } from 'msw';
import type { RentabilidadeResponse, RentabilidadeSerieMes } from '@/interfaces/rentabilidade';
import { API } from './server';

/** Dados e handlers da Rentabilidade da obra (Admin/Master). Formato real do backend (backend/docs/API.md). */
export const OBRA_ID = '770e8400-e29b-41d4-a716-446655440000';
export const ROTA_RENTABILIDADE = `/admin/obras/${OBRA_ID}/rentabilidade`;
export const ROTULO_FORMULAS = 'Fórmulas provisórias: margem e projeção ainda não foram confirmadas com o engenheiro.';

export const mesRentabilidade = (over: Partial<RentabilidadeSerieMes> = {}): RentabilidadeSerieMes => ({
  mes: '2026-07-01',
  receitaMedida: 30000,
  custoReal: 25000,
  margem: 5000,
  receitaMedidaAcumulada: 30000,
  custoRealAcumulado: 25000,
  margemAcumulada: 5000,
  ...over,
});

export const rentabilidade = (over: Partial<RentabilidadeResponse> = {}): RentabilidadeResponse => ({
  obraId: OBRA_ID,
  hoje: '2026-10-20',
  receita: {
    valorContratado: 100000,
    valorMedido: 50000,
    valorFaturado: 40000,
    valorRecebido: 30000,
    saldoAMedir: 50000,
  },
  custo: {
    custoReal: 30000,
    custoPorCategoria: [
      { categoria: 'MaoDeObra', valor: 15000, percentualDoCusto: 50, percentualDaReceita: 30 },
      { categoria: 'Material', valor: 10000, percentualDoCusto: 33.3, percentualDaReceita: 20 },
      { categoria: 'Equipamento', valor: 5000, percentualDoCusto: 16.7, percentualDaReceita: 10 },
    ],
  },
  margem: { margemReais: 20000, margemPercentual: 40, margemDeCaixaReais: 0 },
  projecao: {
    avancoReal: 50,
    custoEstimadoNoTermino: 60000,
    margemProjetadaReais: 40000,
    margemProjetadaPercentual: 40,
  },
  serieMensal: [
    mesRentabilidade(),
    mesRentabilidade({
      mes: '2026-08-01',
      receitaMedida: 20000,
      custoReal: 5000,
      margem: 15000,
      receitaMedidaAcumulada: 50000,
      custoRealAcumulado: 30000,
      margemAcumulada: 20000,
    }),
  ],
  truncado: false,
  limiteMeses: 60,
  avisos: [],
  formulasProvisorias: true,
  rotuloFormulas: ROTULO_FORMULAS,
  ...over,
});

/** Obra sem movimento: zeros, série vazia, nulos onde o backend devolve `null`. */
export const rentabilidadeVazia = (): RentabilidadeResponse =>
  rentabilidade({
    receita: { valorContratado: 0, valorMedido: 0, valorFaturado: 0, valorRecebido: null, saldoAMedir: 0 },
    custo: {
      custoReal: 0,
      custoPorCategoria: [
        { categoria: 'MaoDeObra', valor: 0, percentualDoCusto: null, percentualDaReceita: null },
        { categoria: 'Material', valor: 0, percentualDoCusto: null, percentualDaReceita: null },
        { categoria: 'Equipamento', valor: 0, percentualDoCusto: null, percentualDaReceita: null },
      ],
    },
    margem: { margemReais: 0, margemPercentual: null, margemDeCaixaReais: null },
    projecao: {
      avancoReal: 0,
      custoEstimadoNoTermino: null,
      margemProjetadaReais: null,
      margemProjetadaPercentual: null,
    },
    serieMensal: [],
  });

/** Handler da rentabilidade da obra; guarda o Authorization de cada chamada. */
export function rentabilidadeApi(resposta: RentabilidadeResponse = rentabilidade()) {
  const api = {
    autorizacoes: [] as string[],
    get chamadas() {
      return api.autorizacoes.length;
    },
    handlers: [
      http.get(`${API}/obras/:obraId/rentabilidade`, ({ request }) => {
        api.autorizacoes.push(request.headers.get('authorization') ?? '');
        return HttpResponse.json(resposta);
      }),
    ],
  };
  return api;
}
