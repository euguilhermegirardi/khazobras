import type { ObraStatus, ObraStatusRequest } from '@/interfaces/obra';

export const OBRA_STATUS_LABEL: Record<ObraStatus, string> = {
  EmAndamento: 'Em andamento',
  Concluida: 'Concluída',
  Pausada: 'Pausada',
};

/** Cor do badge por status (mapa de cores: .claude/rules/frontend-design.md). */
export const OBRA_STATUS_BADGE: Record<ObraStatus, 'info' | 'success' | 'warning'> = {
  EmAndamento: 'info',
  Concluida: 'success',
  Pausada: 'warning',
};

/** Escrita (PUT): resposta PascalCase -> corpo snake_case. O caminho de volta é `OBRA_STATUS_DA_RESPOSTA`. */
export const OBRA_STATUS_REQUEST: Record<ObraStatus, ObraStatusRequest> = {
  EmAndamento: 'em_andamento',
  Concluida: 'concluida',
  Pausada: 'pausada',
};

/** Leitura: valor snake_case do formulário -> status da resposta (rótulo e cor). */
export const OBRA_STATUS_DA_RESPOSTA: Record<ObraStatusRequest, ObraStatus> = {
  em_andamento: 'EmAndamento',
  concluida: 'Concluida',
  pausada: 'Pausada',
};

/** Opções do select de status (só na edição), na ordem do ciclo de vida. */
export const OBRA_STATUS_OPCOES: { value: ObraStatusRequest; label: string }[] = [
  { value: 'em_andamento', label: OBRA_STATUS_LABEL.EmAndamento },
  { value: 'pausada', label: OBRA_STATUS_LABEL.Pausada },
  { value: 'concluida', label: OBRA_STATUS_LABEL.Concluida },
];

/** Limites do backend (validator de POST/PUT /obras). */
export const OBRA_NOME_MAX = 150;
export const OBRA_ENDERECO_MAX = 255;
export const OBRA_CLIENTE_MAX = 150;
