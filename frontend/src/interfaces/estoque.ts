/** Espelha EstoqueItemResponse (GET/POST/PUT /obras/{obraId}/estoque/itens). `quantidadeAtual` só muda por movimentação. */
export interface EstoqueItem {
  id: string;
  obraId: string;
  nome: string;
  unidade: string;
  quantidadeAtual: number;
  createdAt: string;
  updatedAt: string;
}

/** Corpo do POST/PUT do item: só nome e unidade (o saldo nasce 0 e nunca é editado). */
export interface EstoqueItemRequest {
  nome: string;
  unidade: string;
}

/** Tipo da movimentação como a API responde (PascalCase). */
export type EstoqueMovimentacaoTipo = 'Entrada' | 'Saida';

/** Tipo da movimentação como o request espera (snake_case, sem diferenciar caixa). */
export type EstoqueMovimentacaoTipoRequest = 'entrada' | 'saida';

/** Espelha EstoqueMovimentacaoResponse. `data` é "yyyy-MM-dd". */
export interface EstoqueMovimentacao {
  id: string;
  itemId: string;
  tipo: EstoqueMovimentacaoTipo;
  quantidade: number;
  data: string;
  createdAt: string;
}

/** Corpo do POST de movimentação. */
export interface EstoqueMovimentacaoRequest {
  tipo: EstoqueMovimentacaoTipoRequest;
  quantidade: number;
  data: string;
}

/** Resposta (201) do POST de movimentação: a movimentação e o saldo do item logo depois dela. */
export interface EstoqueMovimentacaoResultado {
  movimentacao: EstoqueMovimentacao;
  quantidadeAtual: number;
}

/** Filtros da lista (já normalizados: texto aparado, vazio = ausente). */
export interface EstoqueFiltros {
  busca?: string;
}
