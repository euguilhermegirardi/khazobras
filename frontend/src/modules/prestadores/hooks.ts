import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PrestadorFiltros, PrestadorRequest } from '@/interfaces/prestadores';
import { createPrestador, deletePrestador, listPrestadores, updatePrestador } from './api';

/** Prefixo de todas as listas da obra: invalidar por ele relê a lista filtrada e a completa. */
export const prestadoresKey = (obraId: string) => ['obra', obraId, 'prestadores'] as const;

const listaKey = (obraId: string, filtros: PrestadorFiltros) => [...prestadoresKey(obraId), filtros] as const;

/** Lista com a busca no servidor. Mantém a lista anterior na tela enquanto a nova carrega. */
export const usePrestadores = (obraId: string, filtros: PrestadorFiltros) =>
  useQuery({
    queryKey: listaKey(obraId, filtros),
    queryFn: ({ signal }) => listPrestadores(obraId, filtros, signal),
    placeholderData: keepPreviousData,
  });

/**
 * Lista inteira da obra (sem busca; mesma chave da lista sem filtros, então vira uma só requisição): alimenta o cartão
 * "Total contratado", que não pode encolher quando a lista é filtrada.
 */
export const usePrestadoresDaObra = (obraId: string) =>
  useQuery({
    queryKey: listaKey(obraId, {}),
    queryFn: ({ signal }) => listPrestadores(obraId, {}, signal),
  });

export const useCriarPrestador = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PrestadorRequest) => createPrestador(obraId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: prestadoresKey(obraId) }),
  });
};

/** Mesmo se falhar (404: removido por outra pessoa) a lista precisa refletir o servidor. */
export const useAtualizarPrestador = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: PrestadorRequest }) => updatePrestador(obraId, id, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: prestadoresKey(obraId) }),
  });
};

export const useRemoverPrestador = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePrestador(obraId, id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: prestadoresKey(obraId) }),
  });
};
