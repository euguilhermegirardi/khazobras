import type { EstoqueMovimentacaoTipo, EstoqueMovimentacaoTipoRequest } from '@/interfaces/estoque';

/** Limites do backend (validator de POST/PUT do item, da movimentação e do GET de /obras/{obraId}/estoque/itens). */
export const ESTOQUE_NOME_MAX = 150;
export const ESTOQUE_UNIDADE_MAX = 20;
export const ESTOQUE_BUSCA_MAX = 150;

/** Maior quantidade de uma movimentação e maior saldo (NUMERIC(12,2)). */
export const QUANTIDADE_MAX = 9_999_999_999.99;

/** Menor data aceita numa movimentação (o backend recusa antes disso e depois de hoje). */
export const MOVIMENTACAO_DATA_MIN = '2000-01-01';

/** Quantas movimentações o backend devolve no máximo; ao chegar nisso a lista pode estar cortada. */
export const HISTORICO_LIMITE = 500;

/** Espera depois da última tecla antes de buscar no servidor. */
export const BUSCA_DEBOUNCE_MS = 300;

/** Sugestões de unidade (o campo é texto livre; o backend não tem enum). */
export const UNIDADES_SUGERIDAS = ['un', 'kg', 'm', 'm²', 'm³', 'saco', 'lata', 'barra', 'caixa'] as const;

/** Rótulo do tipo na resposta da API. */
export const MOVIMENTACAO_TIPO_LABEL: Record<EstoqueMovimentacaoTipo, string> = {
  Entrada: 'Entrada',
  Saida: 'Saída',
};

/** Cor do badge (tokens existentes): entrada = verde, saída = âmbar. O texto sempre acompanha a cor. */
export const MOVIMENTACAO_TIPO_BADGE: Record<EstoqueMovimentacaoTipo, 'success' | 'warning'> = {
  Entrada: 'success',
  Saida: 'warning',
};

/** Opções do seletor de tipo (valor do request em snake_case). */
export const MOVIMENTACAO_TIPO_OPCOES: ReadonlyArray<{ value: EstoqueMovimentacaoTipoRequest; label: string }> = [
  { value: 'entrada', label: 'Entrada' },
  { value: 'saida', label: 'Saída' },
];
