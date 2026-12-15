/** Espelha FornecedorResponse (GET/POST/PUT /fornecedores). `cnpjCpf` volta como foi digitado. */
export interface Fornecedor {
  id: string;
  nome: string;
  cnpjCpf: string | null;
  contato: string | null;
  categoria: string | null;
  ativo: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Corpo do POST/PUT /fornecedores. O PUT é substituição completa: sempre todos os campos. */
export interface FornecedorRequest {
  nome: string;
  cnpjCpf: string | null;
  contato: string | null;
  categoria: string | null;
  ativo: boolean;
}

/** Situação escolhida no filtro da lista. `todos` não envia `ativo`. */
export type FornecedorSituacaoFiltro = 'todos' | 'ativos' | 'inativos';

/** Filtros da lista (já normalizados: texto aparado, vazio = ausente). */
export interface FornecedorFiltros {
  busca?: string;
  ativo?: boolean;
  categoria?: string;
}
