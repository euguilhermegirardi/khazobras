import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ProximaAcao, ProximaAcaoRequest, ProximasAcoesFiltros } from '@/interfaces/proximasAcoes';
import { createProximaAcao, deleteProximaAcao, listProximasAcoes, updateProximaAcao } from './api';

/** Prefixo de todas as listas da obra: invalidar por ele relê a lista filtrada e a completa. */
export const proximasAcoesKey = (obraId: string) => ['obra', obraId, 'proximas-acoes'] as const;

const listaKey = (obraId: string, filtros: ProximasAcoesFiltros) => [...proximasAcoesKey(obraId), filtros] as const;

/** Lista com busca e status no servidor. Mantém a lista anterior na tela enquanto a nova carrega. */
export const useProximasAcoes = (obraId: string, filtros: ProximasAcoesFiltros) =>
  useQuery({
    queryKey: listaKey(obraId, filtros),
    queryFn: ({ signal }) => listProximasAcoes(obraId, filtros, signal),
    placeholderData: keepPreviousData,
  });

export interface ResumoProximasAcoes {
  total: number;
  /** Pendentes e em andamento. */
  emAberto: number;
  /** Marcadas como atrasadas pela API. */
  atrasadas: number;
  concluidas: number;
}

const resumir = (lista: ProximaAcao[]): ResumoProximasAcoes => ({
  total: lista.length,
  emAberto: lista.filter((a) => a.status !== 'Concluida').length,
  atrasadas: lista.filter((a) => a.atrasada).length,
  concluidas: lista.filter((a) => a.status === 'Concluida').length,
});

/**
 * Lista inteira da obra (sem filtro; mesma chave da lista sem filtros, então vira uma só requisição): alimenta o
 * resumo, que não pode mudar quando a lista é filtrada.
 */
export const useResumoProximasAcoes = (obraId: string) =>
  useQuery({
    queryKey: listaKey(obraId, {}),
    queryFn: ({ signal }) => listProximasAcoes(obraId, {}, signal),
    select: resumir,
  });

export const useCriarProximaAcao = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ProximaAcaoRequest) => createProximaAcao(obraId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: proximasAcoesKey(obraId) }),
  });
};

/** Edita e troca o status. Mesmo se falhar (404: removida por outra pessoa) a lista precisa refletir o servidor. */
export const useAtualizarProximaAcao = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ProximaAcaoRequest }) => updateProximaAcao(obraId, id, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: proximasAcoesKey(obraId) }),
  });
};

export const useRemoverProximaAcao = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteProximaAcao(obraId, id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: proximasAcoesKey(obraId) }),
  });
};
