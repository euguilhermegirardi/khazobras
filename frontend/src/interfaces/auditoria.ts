/** Item da listagem geral `GET /auditoria` (somente Master). Espelha o DTO do backend. */
export interface RegistroAuditoria {
  id: string;
  /** Nulo = ação sem autor ("Sistema"). */
  userId: string | null;
  /** Nulo com `userId` preenchido = usuário removido. */
  usuarioNome: string | null;
  usuarioEmail: string | null;
  /** Código gravado (ex.: `obra_criada`); a tela traduz e cai no código cru se for desconhecido. */
  acao: string;
  entidade: string;
  entidadeId: string | null;
  /** Objeto JSON (ou array) já mascarado: todo valor `"***"` está oculto. `null` se vazio ou ilegível. */
  detalhes: unknown;
  /** Instante em UTC (`...Z`). */
  createdAt: string;
}

/** `GET /auditoria/opcoes`: valores distintos já gravados, para os seletores. */
export interface OpcoesAuditoria {
  acoes: string[];
  entidades: string[];
}

/** Filtros da listagem; só entram os preenchidos (texto vazio equivale a filtro ausente). */
export interface AuditoriaFiltros {
  busca?: string;
  acao?: string;
  entidade?: string;
  /** `yyyy-MM-dd`, inclusivo, em UTC. */
  de?: string;
  /** `yyyy-MM-dd`, inclusivo, em UTC; não pode ser anterior a `de`. */
  ate?: string;
}

/** Nó da árvore de `detalhes` pronta para exibir (montada em `modules/historico/detalhes.ts`). */
export type DetalheNo =
  | { tipo: 'valor'; id: string; rotulo: string; texto: string; oculto: boolean }
  | { tipo: 'grupo'; id: string; rotulo: string; filhos: DetalheNo[] }
  | { tipo: 'lista'; id: string; rotulo: string; itens: DetalheNo[] };
