import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EstoqueFiltros, EstoqueItem, EstoqueItemRequest, EstoqueMovimentacaoRequest } from '@/interfaces/estoque';
import {
  createEstoqueItem,
  createEstoqueMovimentacao,
  deleteEstoqueItem,
  listEstoqueItens,
  listEstoqueMovimentacoes,
  updateEstoqueItem,
} from './api';

/** Prefixo de tudo do estoque da obra: invalidar por ele relê as listas e os históricos. */
export const estoqueKey = (obraId: string) => ['obra', obraId, 'estoque'] as const;

/** Prefixo das listas de itens (filtradas ou não). */
const itensKey = (obraId: string) => [...estoqueKey(obraId), 'itens'] as const;

const listaKey = (obraId: string, filtros: EstoqueFiltros) => [...itensKey(obraId), filtros] as const;

const movimentacoesKey = (obraId: string, itemId: string) => [...itensKey(obraId), itemId, 'movimentacoes'] as const;

/** Lista com a busca no servidor. Mantém a lista anterior na tela enquanto a nova carrega. */
export const useEstoqueItens = (obraId: string, filtros: EstoqueFiltros) =>
  useQuery({
    queryKey: listaKey(obraId, filtros),
    queryFn: ({ signal }) => listEstoqueItens(obraId, filtros, signal),
    placeholderData: keepPreviousData,
  });

/**
 * Lista inteira da obra (sem busca; mesma chave da lista sem filtros, então vira uma só requisição): alimenta o cartão
 * "Itens em estoque", que não pode encolher quando a lista é filtrada.
 */
export const useEstoqueItensDaObra = (obraId: string) =>
  useQuery({
    queryKey: listaKey(obraId, {}),
    queryFn: ({ signal }) => listEstoqueItens(obraId, {}, signal),
  });

/** Histórico do item (as 500 mais recentes). Só é usado com o diálogo de histórico aberto. */
export const useEstoqueMovimentacoes = (obraId: string, itemId: string) =>
  useQuery({
    queryKey: movimentacoesKey(obraId, itemId),
    queryFn: ({ signal }) => listEstoqueMovimentacoes(obraId, itemId, signal),
  });

export const useCriarEstoqueItem = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: EstoqueItemRequest) => createEstoqueItem(obraId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: estoqueKey(obraId) }),
  });
};

/** Mesmo se falhar (404: removido por outra pessoa) a lista precisa refletir o servidor. */
export const useAtualizarEstoqueItem = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: EstoqueItemRequest }) => updateEstoqueItem(obraId, id, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: estoqueKey(obraId) }),
  });
};

/** Mesmo se falhar (404 ou 409) a lista precisa refletir o servidor. */
export const useRemoverEstoqueItem = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteEstoqueItem(obraId, id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: estoqueKey(obraId) }),
  });
};

/**
 * Registra a movimentação e já grava o saldo novo (`quantidadeAtual` da resposta) no item da lista em cache, sem
 * esperar a releitura; depois invalida tudo da obra (listas e históricos). Em 404/409 também relê, para refletir o servidor.
 */
export const useRegistrarMovimentacao = (obraId: string, itemId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: EstoqueMovimentacaoRequest) => createEstoqueMovimentacao(obraId, itemId, body),
    onSuccess: ({ quantidadeAtual }) => {
      // As listas têm a chave `[..., 'itens', filtros]` (5 partes); os históricos têm 6 e não entram.
      queryClient.setQueriesData<EstoqueItem[]>(
        { queryKey: itensKey(obraId), predicate: (query) => query.queryKey.length === 5 },
        (itens) => itens?.map((item) => (item.id === itemId ? { ...item, quantidadeAtual } : item)),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: estoqueKey(obraId) }),
  });
};
