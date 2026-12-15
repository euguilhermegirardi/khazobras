import type { Fornecedor, FornecedorFiltros, FornecedorRequest } from '@/interfaces/fornecedores';
import { apiRequest } from '@/services/apiClient';

/** Query string só com o que foi preenchido: nunca `?ativo=` nem `?busca=` vazios. */
const toQuery = (filtros: FornecedorFiltros): string => {
  const params = new URLSearchParams();
  if (filtros.busca) params.set('busca', filtros.busca);
  if (filtros.ativo !== undefined) params.set('ativo', String(filtros.ativo));
  if (filtros.categoria) params.set('categoria', filtros.categoria);
  const query = params.toString();
  return query ? `?${query}` : '';
};

/** Admin/Master. Array simples ordenado por nome, sem paginação. */
export const listFornecedores = (filtros: FornecedorFiltros, signal?: AbortSignal): Promise<Fornecedor[]> =>
  apiRequest<Fornecedor[]>(`/fornecedores${toQuery(filtros)}`, { signal });

/** 201 com o fornecedor; 400 por campo; 409 CNPJ/CPF já cadastrado. */
export const createFornecedor = (body: FornecedorRequest): Promise<Fornecedor> =>
  apiRequest<Fornecedor>('/fornecedores', { method: 'POST', body: { ...body } });

/** Substituição completa (`ativo` obrigatório). 200; 404 (removido); 400 por campo; 409 de documento de outro registro. */
export const updateFornecedor = (id: string, body: FornecedorRequest): Promise<Fornecedor> =>
  apiRequest<Fornecedor>(`/fornecedores/${id}`, { method: 'PUT', body: { ...body } });

/** 204, exclusão definitiva; 404 se já não existe. */
export const deleteFornecedor = (id: string): Promise<void> =>
  apiRequest<void>(`/fornecedores/${id}`, { method: 'DELETE' });
