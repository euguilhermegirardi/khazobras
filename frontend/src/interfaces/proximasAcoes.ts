/** Status como o request e o filtro esperam (snake_case). */
export type ProximaAcaoStatusRequest = 'pendente' | 'em_andamento' | 'concluida';

/** Status como a API responde (PascalCase). */
export type ProximaAcaoStatus = 'Pendente' | 'EmAndamento' | 'Concluida';

/**
 * Espelha ProximaAcaoResponse (GET/POST/PUT /obras/{obraId}/proximas-acoes). `responsavel` e `prazo` podem ser null.
 * `atrasada` vem pronta da API (prazo anterior a hoje em São Paulo e status diferente de Concluida): a tela não recalcula.
 */
export interface ProximaAcao {
  id: string;
  obraId: string;
  descricao: string;
  responsavel: string | null;
  /** DATE "yyyy-MM-dd". */
  prazo: string | null;
  status: ProximaAcaoStatus;
  atrasada: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Corpo do POST/PUT. O PUT é substituição completa: responsavel e prazo ausentes limpam o valor. */
export interface ProximaAcaoRequest {
  descricao: string;
  responsavel: string | null;
  prazo: string | null;
  status: ProximaAcaoStatusRequest;
}

/** Filtros da lista (já normalizados: texto aparado, vazio = ausente). */
export interface ProximasAcoesFiltros {
  busca?: string;
  status?: ProximaAcaoStatusRequest;
}
