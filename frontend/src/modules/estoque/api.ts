import type {
  EstoqueFiltros,
  EstoqueItem,
  EstoqueItemRequest,
  EstoqueMovimentacao,
  EstoqueMovimentacaoRequest,
  EstoqueMovimentacaoResultado,
} from '@/interfaces/estoque';
import { apiRequest } from '@/services/apiClient';

/** Query string só com o que foi preenchido: nunca `?busca=` vazio. */
const toQuery = (filtros: EstoqueFiltros): string => {
  const params = new URLSearchParams();
  if (filtros.busca) params.set('busca', filtros.busca);
  const query = params.toString();
  return query ? `?${query}` : '';
};

const base = (obraId: string) => `/obras/${encodeURIComponent(obraId)}/estoque/itens`;
const itemPath = (obraId: string, itemId: string) => `${base(obraId)}/${encodeURIComponent(itemId)}`;

/** Admin/Master. Array simples ordenado por nome, sem paginação. 404 = obra inexistente; 403 = sem acesso. */
export const listEstoqueItens = (
  obraId: string,
  filtros: EstoqueFiltros,
  signal?: AbortSignal,
): Promise<EstoqueItem[]> => apiRequest<EstoqueItem[]>(`${base(obraId)}${toQuery(filtros)}`, { signal });

/** 201 com o item (saldo 0); 400 por campo; 404 se a obra não existe. */
export const createEstoqueItem = (obraId: string, body: EstoqueItemRequest): Promise<EstoqueItem> =>
  apiRequest<EstoqueItem>(base(obraId), { method: 'POST', body: { ...body } });

/** Altera nome e unidade (nunca o saldo). 200; 404 (removido ou de outra obra); 400 por campo. */
export const updateEstoqueItem = (obraId: string, itemId: string, body: EstoqueItemRequest): Promise<EstoqueItem> =>
  apiRequest<EstoqueItem>(itemPath(obraId, itemId), { method: 'PUT', body: { ...body } });

/** 204; 409 se o item tem movimentações; 404 se já não existe. */
export const deleteEstoqueItem = (obraId: string, itemId: string): Promise<void> =>
  apiRequest<void>(itemPath(obraId, itemId), { method: 'DELETE' });

/** As 500 movimentações mais recentes (data desc); 404 se a obra ou o item não existem. */
export const listEstoqueMovimentacoes = (
  obraId: string,
  itemId: string,
  signal?: AbortSignal,
): Promise<EstoqueMovimentacao[]> =>
  apiRequest<EstoqueMovimentacao[]>(`${itemPath(obraId, itemId)}/movimentacoes`, { signal });

/** 201 `{ movimentacao, quantidadeAtual }`; 409 (saída maior que o saldo ou saldo acima do limite); 400 por campo. */
export const createEstoqueMovimentacao = (
  obraId: string,
  itemId: string,
  body: EstoqueMovimentacaoRequest,
): Promise<EstoqueMovimentacaoResultado> =>
  apiRequest<EstoqueMovimentacaoResultado>(`${itemPath(obraId, itemId)}/movimentacoes`, {
    method: 'POST',
    body: { ...body },
  });
