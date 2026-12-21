import { Cloud, CloudRain, CloudRainWind, type LucideIcon, Sun } from 'lucide-react';
import type { Clima, ClimaRequest, CondicaoTrabalho, CondicaoTrabalhoRequest } from '@/interfaces/rdo';

export const RDO_PAGE_SIZE = 20;

/** Limites do backend (RdoRequestValidator). */
export const RDO_FUNCAO_MAX = 80;
export const RDO_QUANTIDADE_MAX = 999;
export const RDO_EQUIPE_MAX = 30;
export const RDO_SERVICOS_MAX = 4000;
export const RDO_OCORRENCIAS_MAX = 4000;
export const RDO_OBSERVACOES_MAX = 2000;
/** Intervalo de anos aceito pelo backend. */
export const RDO_ANO_MINIMO = 2000;
export const RDO_ANO_MAXIMO = 2100;

/** Ordem das opções dos seletores (do melhor para o pior tempo). */
export const CLIMAS: readonly Clima[] = ['Sol', 'Nublado', 'Chuva', 'ChuvaForte'];
export const CONDICOES: readonly CondicaoTrabalho[] = ['Normal', 'Parcial', 'Paralisado'];

/** Resposta (PascalCase) -> request (snake_case). */
export const CLIMA_REQUEST: Readonly<Record<Clima, ClimaRequest>> = {
  Sol: 'sol',
  Nublado: 'nublado',
  Chuva: 'chuva',
  ChuvaForte: 'chuva_forte',
};

/** Request -> resposta, para preencher o formulário de edição a partir do detalhe. */
export const CLIMA_DA_RESPOSTA: Readonly<Record<ClimaRequest, Clima>> = {
  sol: 'Sol',
  nublado: 'Nublado',
  chuva: 'Chuva',
  chuva_forte: 'ChuvaForte',
};

export const CONDICAO_REQUEST: Readonly<Record<CondicaoTrabalho, CondicaoTrabalhoRequest>> = {
  Normal: 'normal',
  Parcial: 'parcial',
  Paralisado: 'paralisado',
};

export const CONDICAO_DA_RESPOSTA: Readonly<Record<CondicaoTrabalhoRequest, CondicaoTrabalho>> = {
  normal: 'Normal',
  parcial: 'Parcial',
  paralisado: 'Paralisado',
};

export const CLIMA_LABEL: Readonly<Record<Clima, string>> = {
  Sol: 'Sol',
  Nublado: 'Nublado',
  Chuva: 'Chuva',
  ChuvaForte: 'Chuva forte',
};

export const CLIMA_ICON: Readonly<Record<Clima, LucideIcon>> = {
  Sol: Sun,
  Nublado: Cloud,
  Chuva: CloudRain,
  ChuvaForte: CloudRainWind,
};

export const CONDICAO_LABEL: Readonly<Record<CondicaoTrabalho, string>> = {
  Normal: 'Normal',
  Parcial: 'Parcial',
  Paralisado: 'Paralisado',
};

/** Mapa de status -> cor do `frontend-design.md`: normal = concluído (verde), parcial = atenção, paralisado = vermelho. */
export const CONDICAO_BADGE: Readonly<Record<CondicaoTrabalho, 'success' | 'warning' | 'danger'>> = {
  Normal: 'success',
  Parcial: 'warning',
  Paralisado: 'danger',
};
