/** Espelha PrestadorResponse (GET/POST/PUT /obras/{obraId}/prestadores). `funcao` e `valorContrato` podem ser null. */
export interface Prestador {
  id: string;
  obraId: string;
  nome: string;
  funcao: string | null;
  valorContrato: number | null;
  createdAt: string;
  updatedAt: string;
}

/** Corpo do POST/PUT. O PUT é substituição completa: sempre todos os campos (omitido vira null no servidor). */
export interface PrestadorRequest {
  nome: string;
  funcao: string | null;
  valorContrato: number | null;
}

/** Filtros da lista (já normalizados: texto aparado, vazio = ausente). */
export interface PrestadorFiltros {
  busca?: string;
}
