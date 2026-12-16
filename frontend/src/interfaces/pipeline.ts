/** Etapa como o request e o filtro esperam (minúsculas, sem acento). */
export type PipelineEtapaRequest = 'lead' | 'contato' | 'proposta' | 'negociacao' | 'ganho' | 'perdido';

/** Etapa como a API responde quando é uma das seis (PascalCase). */
export type PipelineEtapa = 'Lead' | 'Contato' | 'Proposta' | 'Negociacao' | 'Ganho' | 'Perdido';

/**
 * Espelha PipelineResponse (GET/POST/PUT /pipeline). `valorEstimado` e `probabilidade` são internos (Admin/Master).
 * `etapaFunil` é uma das seis etapas em PascalCase; dado antigo fora da lista volta como o texto guardado.
 */
export interface Oportunidade {
  id: string;
  nomeClientePotencial: string;
  valorEstimado: number | null;
  probabilidade: number | null;
  etapaFunil: string;
  createdAt: string;
  updatedAt: string;
}

/** Corpo do POST/PUT /pipeline. O PUT é substituição completa: omitir valor ou probabilidade os zera. */
export interface OportunidadeRequest {
  nomeClientePotencial: string;
  valorEstimado: number | null;
  probabilidade: number | null;
  etapaFunil: PipelineEtapaRequest;
}

/** Filtros da lista (já normalizados: texto aparado, vazio = ausente). */
export interface PipelineFiltros {
  busca?: string;
  etapa?: PipelineEtapaRequest;
}
