/** Reserva local: só usada quando o backend não manda `rotuloFormulas`. */
export const AVISO_FORMULAS =
  'Fórmulas provisórias: SPI = avanço real ÷ planejado; CPI = valor agregado ÷ custo real. Os cortes de cor (1,00 e 0,90) ainda não foram confirmados com o engenheiro.';

/** Reserva local: o backend já manda um aviso quando `truncado`; este só entra se `avisos` vier vazio. */
export const AVISO_TRUNCADO = 'A série mensal foi limitada; os totais continuam completos.';

export const MENSAGEM_VAZIO = 'Sem etapas ainda';

export const NOTA_ESTIMADO =
  'O passado é estimado (o sistema não guarda histórico de avanço); só o ponto de hoje é exato.';

/** Gráfico: SPI (azul) e CPI (verde); mesma constante na legenda e no gráfico (checklist 8d). */
export const COR_SPI = 'var(--chart-1)';
export const COR_CPI = 'var(--chart-2)';
export const NOME_SPI = 'SPI';
export const NOME_CPI = 'CPI';
export const NOME_REFERENCIA = 'Referência 1,00';

export const ALTURA_GRAFICO = 280;
/** Largura usada só antes da primeira medição do contêiner (e no jsdom, sem layout). */
export const LARGURA_INICIAL_GRAFICO = 560;
/** Espaço à direita do gráfico para o último rótulo do eixo X não ser cortado (mínimo exigido: 28). */
export const MARGEM_DIREITA_GRAFICO = 32;

/** Cortes provisórios de cor de SPI/CPI (orquestrador): >= 1 verde; 0,9 a < 1 âmbar; abaixo vermelho. */
export const CORTE_VERDE = 1;
export const CORTE_AMBAR = 0.9;
