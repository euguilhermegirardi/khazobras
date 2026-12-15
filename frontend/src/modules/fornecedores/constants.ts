import type { FornecedorSituacaoFiltro } from '@/interfaces/fornecedores';

/** Limites do backend (validator de POST/PUT /fornecedores e do GET). */
export const FORNECEDOR_NOME_MAX = 150;
export const FORNECEDOR_CNPJ_CPF_MAX = 20;
export const FORNECEDOR_CONTATO_MAX = 150;
export const FORNECEDOR_CATEGORIA_MAX = 100;
export const FORNECEDOR_BUSCA_MAX = 150;

/** Espera depois da última tecla antes de buscar no servidor. */
export const BUSCA_DEBOUNCE_MS = 300;

export const FORNECEDOR_ATIVO_LABEL: Record<'ativo' | 'inativo', string> = {
  ativo: 'Ativo',
  inativo: 'Inativo',
};

/** Situação -> cor do Badge (mapa de status do design). */
export const FORNECEDOR_ATIVO_BADGE: Record<'ativo' | 'inativo', 'success' | 'neutral'> = {
  ativo: 'success',
  inativo: 'neutral',
};

export const FORNECEDOR_SITUACAO_OPCOES: { value: FornecedorSituacaoFiltro; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'ativos', label: 'Ativos' },
  { value: 'inativos', label: 'Inativos' },
];

/** Valor do filtro de categoria que significa "sem filtro". */
export const CATEGORIA_TODAS = '';
