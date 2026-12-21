/** Espelha ObraStatus do backend (resposta em PascalCase). */
export type ObraStatus = 'EmAndamento' | 'Concluida' | 'Pausada';

/** Status no corpo do PUT /obras/{id} (request em snake_case). Mapa de ida: `OBRA_STATUS_REQUEST` (constants do módulo). */
export type ObraStatusRequest = 'em_andamento' | 'concluida' | 'pausada';

/** Espelha ObraResponse. Datas DATE chegam como "yyyy-MM-dd". */
export interface Obra {
  id: string;
  nome: string;
  endereco: string | null;
  valorContratado: number;
  dataInicio: string | null;
  dataPrevisaoTermino: string | null;
  status: ObraStatus;
  createdAt: string;
}

/** Corpo do POST /obras (a obra nasce `EmAndamento`; não há `status`). Opcional vazio vai como null. */
export interface ObraRequest {
  nome: string;
  endereco: string | null;
  valorContratado: number;
  dataInicio: string | null;
  dataPrevisaoTermino: string | null;
}

/** Corpo do PUT /obras/{id}: substituição completa, `status` obrigatório. */
export interface ObraUpdateRequest extends ObraRequest {
  status: ObraStatusRequest;
}
