import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Oportunidade, OportunidadeRequest, PipelineFiltros } from '@/interfaces/pipeline';
import { ETAPAS_EM_ABERTO, etapaParaRequest } from './constants';
import { createOportunidade, deleteOportunidade, listPipeline, updateOportunidade } from './api';

/** Prefixo de todas as listas: invalidar por ele relê a lista filtrada e a completa. */
export const pipelineKey = ['pipeline'] as const;

const listaKey = (filtros: PipelineFiltros) => [...pipelineKey, filtros] as const;

/** Lista com busca e etapa no servidor. Mantém a lista anterior na tela enquanto a nova carrega. */
export const usePipeline = (filtros: PipelineFiltros) =>
  useQuery({
    queryKey: listaKey(filtros),
    queryFn: ({ signal }) => listPipeline(filtros, signal),
    placeholderData: keepPreviousData,
  });

export interface ResumoPipeline {
  /** Oportunidades em lead, contato, proposta ou negociação. */
  emAberto: number;
  /** Soma dos valores estimados das em aberto (sem valor não entra). */
  valorEmAberto: number;
  /** Oportunidades em ganho. */
  ganhas: number;
}

/** Soma em centavos inteiros para não acumular erro de ponto flutuante. Só exibição. */
const resumir = (lista: Oportunidade[]): ResumoPipeline => {
  let emAberto = 0;
  let centavos = 0;
  let ganhas = 0;
  for (const o of lista) {
    const etapa = etapaParaRequest(o.etapaFunil);
    if (etapa === 'ganho') ganhas += 1;
    if (etapa === null || !ETAPAS_EM_ABERTO.includes(etapa)) continue;
    emAberto += 1;
    if (o.valorEstimado !== null) centavos += Math.round(o.valorEstimado * 100);
  }
  return { emAberto, valorEmAberto: centavos / 100, ganhas };
};

/**
 * Funil inteiro (sem filtro; é a mesma chave da lista sem filtros, então vira uma só requisição): alimenta os
 * indicadores, que não podem mudar quando a lista é filtrada.
 */
export const useResumoPipeline = () =>
  useQuery({
    queryKey: listaKey({}),
    queryFn: ({ signal }) => listPipeline({}, signal),
    select: resumir,
  });

export const useCriarOportunidade = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: OportunidadeRequest) => createOportunidade(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: pipelineKey }),
  });
};

/** Edita e move de etapa. Mesmo se falhar (404: removida por outra pessoa) a lista precisa refletir o servidor. */
export const useAtualizarOportunidade = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: OportunidadeRequest }) => updateOportunidade(id, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: pipelineKey }),
  });
};

export const useRemoverOportunidade = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteOportunidade(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: pipelineKey }),
  });
};
