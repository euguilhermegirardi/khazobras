import type { EtapaTone } from '@/utils/etapaStatus';

// Rótulos e cores por status moram na base (utils/etapaStatus.ts): o Gantt do admin usa o mesmo mapa.
export {
  ETAPA_STATUS,
  STATUS_CONCLUIDA,
  STATUS_EM_ANDAMENTO,
  STATUS_NAO_INICIADA,
  type EtapaTone,
} from '@/utils/etapaStatus';

/** Barra cheia da linha do tempo, por token do tema. */
export const BAR_CLASS: Record<EtapaTone, string> = {
  success: 'bg-success',
  info: 'bg-info',
  neutral: 'bg-neutral',
};

/** Barra do período realizado: cor que não é de nenhum status (a legenda usa a mesma classe). */
export const REAL_BAR_CLASS = 'bg-foreground';

/** Marcador de "Hoje": a mesma classe na linha e na legenda (2px para não borrar em posição fracionária). */
export const HOJE_CLASS = 'w-0.5 bg-danger';

/** Largura mínima de um mês (px): abaixo disso a linha do tempo rola dentro do card. Acima, o mês estica. */
export const MONTH_MIN_WIDTH = 48;

/** Largura das colunas fixas Etapa + Situação (px): entra no cálculo da largura mínima da linha do tempo. */
export const LEFT_COLUMNS_WIDTH = 336;

/** Curva S: planejado (azul) e real estimado (âmbar, tracejado), mesma constante na legenda e no gráfico (checklist 8d). */
export const COR_PLANEJADO = 'var(--chart-1)';
export const COR_REAL = 'var(--chart-3)';
export const COR_HOJE = 'var(--danger)';
export const NOME_PLANEJADO = 'Planejado';
export const NOME_REAL = 'Real estimado';
export const TRACEJADO_REAL = '6 4';
export const ALTURA_GRAFICO = 280;
/** Largura usada só antes da primeira medição do contêiner (e no jsdom, sem layout). */
export const LARGURA_INICIAL_GRAFICO = 560;

/** Textos locais, usados só se o backend não mandar `rotuloFormulas` / `avisos`. */
export const AVISO_FORMULAS_CURVA =
  'Fórmulas provisórias: o realizado ao longo do tempo é uma estimativa, porque o sistema não guarda o histórico de avanço.';
export const AVISO_SEM_DATAS_CURVA = 'Há etapas sem datas: elas não entram na curva do planejado.';
export const AVISO_TRUNCADO = 'A curva foi cortada no limite de 120 pontos: o fim da obra não aparece no gráfico.';

export const MENSAGEM_VAZIO = 'O cronograma desta obra ainda não foi cadastrado';
