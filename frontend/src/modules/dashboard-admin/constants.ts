import type { CategoriaCusto, ComparativoStatusRequest } from '@/interfaces/dashboardAdmin';
import type { DashboardEtapaStatus } from '@/interfaces/dashboard';
import type { ObraStatus } from '@/interfaces/obra';

export const AVISO_FORMULAS = 'Indicadores com fórmulas provisórias, a confirmar com o engenheiro.';
export const AVISO_SEM_DATAS =
  'Há etapas sem datas previstas: elas ficam fora do avanço planejado e o SPI pode não refletir a realidade.';

/** Rótulos (a API devolve PascalCase). */
export const CATEGORIA_LABEL: Record<CategoriaCusto, string> = {
  MaoDeObra: 'Mão de obra',
  Material: 'Material',
  Equipamento: 'Equipamento',
};

/** Cores só por token (mesmas do gráfico de custo do protótipo: material, mão de obra, equipamento). */
export const CATEGORIA_COR: Record<CategoriaCusto, string> = {
  MaoDeObra: 'var(--chart-2)',
  Material: 'var(--chart-1)',
  Equipamento: 'var(--chart-3)',
};

/** Gráfico mensal: medido (azul) e custo real (âmbar), mesma constante na legenda e no gráfico (checklist 8d). */
export const COR_MEDIDO = 'var(--chart-1)';
export const COR_CUSTO = 'var(--chart-3)';
export const NOME_MEDIDO = 'Valor medido';
export const NOME_CUSTO = 'Custo real';

export const ALTURA_GRAFICO = 280;
/** Largura usada só antes da primeira medição do contêiner (e no jsdom, sem layout). */
export const LARGURA_INICIAL_GRAFICO = 560;

export const STATUS_LABEL: Record<ObraStatus, string> = {
  EmAndamento: 'Em andamento',
  Concluida: 'Concluída',
  Pausada: 'Pausada',
};

export const STATUS_BADGE: Record<ObraStatus, 'info' | 'success' | 'warning'> = {
  EmAndamento: 'info',
  Concluida: 'success',
  Pausada: 'warning',
};

export const ETAPA_STATUS_LABEL: Record<DashboardEtapaStatus, string> = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
};

export const ETAPA_STATUS_BADGE: Record<DashboardEtapaStatus, 'neutral' | 'info' | 'success'> = {
  nao_iniciada: 'neutral',
  em_andamento: 'info',
  concluida: 'success',
};

/** Valor do filtro "todos os status" (nunca vai para a query). */
export const STATUS_TODOS = 'todos';

export const STATUS_OPCOES: ReadonlyArray<{ value: ComparativoStatusRequest; label: string }> = [
  { value: 'em_andamento', label: 'Em andamento' },
  { value: 'concluida', label: 'Concluída' },
  { value: 'pausada', label: 'Pausada' },
];

/** Limite do backend para `busca` (depois do trim). */
export const COMPARATIVO_BUSCA_MAX = 150;
/** Espera depois da última tecla antes de buscar no servidor. */
export const BUSCA_DEBOUNCE_MS = 300;
