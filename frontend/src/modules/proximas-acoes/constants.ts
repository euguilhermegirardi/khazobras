import type { ProximaAcao, ProximaAcaoStatus, ProximaAcaoStatusRequest } from '@/interfaces/proximasAcoes';

/** Limites do backend (validator de POST/PUT e do GET). */
export const ACAO_DESCRICAO_MAX = 300;
export const ACAO_RESPONSAVEL_MAX = 120;
export const ACAO_BUSCA_MAX = 150;
/** O backend devolve no máximo 500 ações por consulta. */
export const ACOES_TETO = 500;
/** Faixa de datas aceita no `prazo`. */
export const PRAZO_MINIMO = '2000-01-01';
export const PRAZO_MAXIMO = '2100-12-31';

/** Espera depois da última tecla antes de buscar no servidor. */
export const BUSCA_DEBOUNCE_MS = 300;

/** Valor do filtro "todos os status" (nunca vai para a query). */
export const STATUS_TODOS = 'todos';

/** Status na ordem do fluxo (valor do request, rótulo). */
export const STATUS_OPCOES: ReadonlyArray<{ value: ProximaAcaoStatusRequest; label: string }> = [
  { value: 'pendente', label: 'Pendente' },
  { value: 'em_andamento', label: 'Em andamento' },
  { value: 'concluida', label: 'Concluída' },
];

/** Mapas tipados resposta -> request e resposta -> rótulo. */
const STATUS_REQUEST: Readonly<Record<ProximaAcaoStatus, ProximaAcaoStatusRequest>> = {
  Pendente: 'pendente',
  EmAndamento: 'em_andamento',
  Concluida: 'concluida',
};

const STATUS_ROTULO: Readonly<Record<ProximaAcaoStatus, string>> = {
  Pendente: 'Pendente',
  EmAndamento: 'Em andamento',
  Concluida: 'Concluída',
};

export type BadgeVariante = 'neutral' | 'info' | 'success' | 'danger';

const STATUS_BADGE: Readonly<Record<ProximaAcaoStatus, BadgeVariante>> = {
  Pendente: 'neutral',
  EmAndamento: 'info',
  Concluida: 'success',
};

export const statusParaRequest = (status: ProximaAcaoStatus): ProximaAcaoStatusRequest => STATUS_REQUEST[status];

/** Badge da linha: "Atrasada" (vermelho) tem prioridade sobre Pendente e Em andamento. */
export const statusBadge = (
  acao: Pick<ProximaAcao, 'status' | 'atrasada'>,
): { label: string; variant: BadgeVariante } =>
  acao.atrasada
    ? { label: 'Atrasada', variant: 'danger' }
    : { label: STATUS_ROTULO[acao.status], variant: STATUS_BADGE[acao.status] };
