/** Clima como a API devolve (PascalCase). No request vai em snake_case (`ClimaRequest`). */
export type Clima = 'Sol' | 'Nublado' | 'Chuva' | 'ChuvaForte';
export type ClimaRequest = 'sol' | 'nublado' | 'chuva' | 'chuva_forte';

/** Condição de trabalho como a API devolve. No request vai em snake_case (`CondicaoTrabalhoRequest`). */
export type CondicaoTrabalho = 'Normal' | 'Parcial' | 'Paralisado';
export type CondicaoTrabalhoRequest = 'normal' | 'parcial' | 'paralisado';

/** Espelha RdoResumoResponse (item de GET /obras/{obraId}/rdo). `servicosExecutados` vem truncado em 200 caracteres. */
export interface RdoResumo {
  id: string;
  /** `yyyy-MM-dd`. */
  data: string;
  climaManha: Clima;
  climaTarde: Clima;
  condicaoTrabalho: CondicaoTrabalho;
  totalPessoas: number;
  servicosExecutados: string;
  temOcorrencias: boolean;
}

export interface RdoEquipeItem {
  funcao: string;
  quantidade: number;
}

/** Espelha RdoResponse (GET/POST/PUT /obras/{obraId}/rdo[/{id}]). */
export interface Rdo {
  id: string;
  obraId: string;
  data: string;
  climaManha: Clima;
  climaTarde: Clima;
  condicaoTrabalho: CondicaoTrabalho;
  equipe: RdoEquipeItem[];
  totalPessoas: number;
  servicosExecutados: string;
  ocorrencias: string | null;
  observacoes: string | null;
  criadoPor: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Corpo do POST/PUT (substituição completa). */
export interface RdoRequest {
  data: string;
  climaManha: ClimaRequest;
  climaTarde: ClimaRequest;
  condicaoTrabalho: CondicaoTrabalhoRequest;
  equipe: RdoEquipeItem[];
  servicosExecutados: string;
  ocorrencias: string | null;
  observacoes: string | null;
}

/** Filtro de período da lista (`yyyy-MM-dd`, inclusivo; ausente = sem limite). */
export interface RdoFiltros {
  dataInicio?: string;
  dataFim?: string;
}
