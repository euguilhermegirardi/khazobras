import type { CategoriaCustoRentabilidade } from '@/interfaces/rentabilidade';

/** Reserva local: só usada quando o backend não manda `rotuloFormulas`. */
export const AVISO_FORMULAS = 'Fórmulas provisórias: margem e projeção ainda não foram confirmadas com o engenheiro.';

/** Reserva local: o backend já manda um aviso quando `truncado`; este só entra se `avisos` vier vazio. */
export const AVISO_TRUNCADO = 'A série mensal foi limitada; os totais continuam completos.';

export const MENSAGEM_VAZIO = 'Sem lançamentos nem medições ainda';

export const CATEGORIA_LABEL: Record<CategoriaCustoRentabilidade, string> = {
  MaoDeObra: 'Mão de obra',
  Material: 'Material',
  Equipamento: 'Equipamento',
};

/** Gráfico mensal: receita medida (azul) e custo real (âmbar); mesma constante na legenda e no gráfico (checklist 8d). */
export const COR_RECEITA = 'var(--chart-1)';
export const COR_CUSTO = 'var(--chart-3)';
/** Margem acumulada (verde): só na aba Acumulado. */
export const COR_MARGEM = 'var(--chart-2)';
export const NOME_RECEITA = 'Receita medida';
export const NOME_CUSTO = 'Custo real';
export const NOME_MARGEM_ACUMULADA = 'Margem acumulada';

export const ALTURA_GRAFICO = 280;
/** Largura usada só antes da primeira medição do contêiner (e no jsdom, sem layout). */
export const LARGURA_INICIAL_GRAFICO = 560;
/** Espaço à direita do gráfico para o último rótulo do eixo X não ser cortado (mínimo exigido: 28). */
export const MARGEM_DIREITA_GRAFICO = 32;
