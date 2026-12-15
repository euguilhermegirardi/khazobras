/**
 * Rótulos dos módulos da obra na linguagem do cliente (iguais aos da sidebar do cliente). Fonte única do sino do
 * cliente (`modules/notificacoes`) e da tela "Notificar cliente" (`modules/notificar-cliente`).
 * Chave em minúsculas, sem acento.
 */
export const MODULO_LABEL: Record<string, string> = {
  dashboard: 'Dashboard',
  cronograma: 'Cronograma',
  medicoes: 'Fechamento',
  fechamento: 'Fechamento',
  financeiro: 'Financeiro',
  contratos: 'Contratos',
  'relatorio-fotografico': 'Relatório fotográfico',
  'relatorio-mensal': 'Relatório mensal',
  projetos: 'Projetos',
};

/** Módulo desconhecido nunca quebra: vira texto legível ("relatorio_extra" -> "Relatorio extra"). */
export function labelDoModulo(modulo: string): string {
  const chave = modulo.trim().toLowerCase();
  const conhecido = Object.hasOwn(MODULO_LABEL, chave) ? MODULO_LABEL[chave] : undefined;
  if (conhecido) return conhecido;
  const legivel = chave.replace(/[-_]+/g, ' ').trim();
  return legivel ? legivel.charAt(0).toUpperCase() + legivel.slice(1) : 'Obra';
}

/** "A", "A e B", "A, B e C". */
export function juntarRotulos(rotulos: string[]): string {
  if (rotulos.length <= 1) return rotulos[0] ?? '';
  return `${rotulos.slice(0, -1).join(', ')} e ${rotulos[rotulos.length - 1] ?? ''}`;
}

/** Frase do item do sino: "Atualizamos: Fechamento e Financeiro" (sem duplicar rótulos). */
export function descreverNotificacao(modulos: string[]): string {
  const rotulos = [...new Set(modulos.map(labelDoModulo))];
  return rotulos.length === 0 ? 'Atualizamos a sua obra' : `Atualizamos: ${juntarRotulos(rotulos)}`;
}
