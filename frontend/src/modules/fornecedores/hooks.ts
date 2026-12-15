import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Fornecedor, FornecedorFiltros, FornecedorRequest } from '@/interfaces/fornecedores';
import { createFornecedor, deleteFornecedor, listFornecedores, updateFornecedor } from './api';

/** Prefixo de todas as listas: invalidar por ele relê a lista filtrada e a completa. */
export const fornecedoresKey = ['fornecedores'] as const;

const listaKey = (filtros: FornecedorFiltros) => [...fornecedoresKey, filtros] as const;

/** Lista com os filtros no servidor. Mantém a lista anterior na tela enquanto a nova carrega. */
export const useFornecedores = (filtros: FornecedorFiltros) =>
  useQuery({
    queryKey: listaKey(filtros),
    queryFn: ({ signal }) => listFornecedores(filtros, signal),
    placeholderData: keepPreviousData,
  });

const sortPtBr = (a: string, b: string) => a.localeCompare(b, 'pt-BR');

export interface ResumoFornecedores {
  /** Fornecedores ativos no cadastro inteiro (sem filtro). */
  ativos: number;
  /** Categorias já usadas, sem repetir (ignora maiúsculas), em ordem alfabética. */
  categorias: string[];
}

const resumir = (lista: Fornecedor[]): ResumoFornecedores => {
  const porChave = new Map<string, string>();
  for (const f of lista) {
    if (f.categoria && !porChave.has(f.categoria.toLowerCase())) porChave.set(f.categoria.toLowerCase(), f.categoria);
  }
  return { ativos: lista.filter((f) => f.ativo).length, categorias: [...porChave.values()].sort(sortPtBr) };
};

/**
 * Cadastro inteiro (sem filtro; é a mesma chave da lista sem filtros, então vira uma só requisição): alimenta o
 * cartão "Fornecedores ativos" e as opções do filtro de categoria, que não podem encolher quando a lista é filtrada.
 */
export const useResumoFornecedores = () =>
  useQuery({
    queryKey: listaKey({}),
    queryFn: ({ signal }) => listFornecedores({}, signal),
    select: resumir,
  });

export const useCriarFornecedor = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: FornecedorRequest) => createFornecedor(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: fornecedoresKey }),
  });
};

/** Mesmo se falhar (404: removido por outra pessoa) a lista precisa refletir o servidor. */
export const useAtualizarFornecedor = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: FornecedorRequest }) => updateFornecedor(id, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: fornecedoresKey }),
  });
};

export const useRemoverFornecedor = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteFornecedor(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: fornecedoresKey }),
  });
};
