import type { PipelineEtapaRequest } from '@/interfaces/pipeline';

/** Limites do backend (validator de POST/PUT e do GET de /pipeline). */
export const PIPELINE_NOME_MAX = 150;
export const PIPELINE_BUSCA_MAX = 150;
export const PROBABILIDADE_MAX = 100;

/** Espera depois da última tecla antes de buscar no servidor. */
export const BUSCA_DEBOUNCE_MS = 300;

/** Valor do filtro "todas as etapas" (nunca vai para a query). */
export const ETAPA_TODAS = 'todas';

/** Etapas do funil na ordem do fluxo (valor do request, rótulo). */
export const ETAPA_OPCOES: ReadonlyArray<{ value: PipelineEtapaRequest; label: string }> = [
  { value: 'lead', label: 'Lead' },
  { value: 'contato', label: 'Contato' },
  { value: 'proposta', label: 'Proposta' },
  { value: 'negociacao', label: 'Negociação' },
  { value: 'ganho', label: 'Ganho' },
  { value: 'perdido', label: 'Perdido' },
];

/** Etapas em aberto (entram nos indicadores "em aberto"); ganho e perdido encerram a oportunidade. */
export const ETAPAS_EM_ABERTO: ReadonlyArray<PipelineEtapaRequest> = ['lead', 'contato', 'proposta', 'negociacao'];

/** Etapa da resposta -> valor do request, ou `null` se estiver fora das seis (dado antigo). Ignora a caixa. */
export function etapaParaRequest(etapaFunil: string): PipelineEtapaRequest | null {
  const achada = ETAPA_OPCOES.find((e) => e.value === etapaFunil.trim().toLowerCase());
  return achada ? achada.value : null;
}

/** Rótulo da etapa da resposta; fora das seis devolve o texto guardado. */
export function etapaRotulo(etapaFunil: string): string {
  const request = etapaParaRequest(etapaFunil);
  return ETAPA_OPCOES.find((e) => e.value === request)?.label ?? etapaFunil;
}
