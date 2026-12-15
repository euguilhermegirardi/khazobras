import { MODULO_LABEL } from '@/utils/modulos';

/**
 * Módulos que o admin pode marcar, na ordem da sidebar do cliente (SPEC §5). `chave` é o valor do request
 * (minúsculas); o rótulo vem do mapa único em `utils/modulos` (o mesmo do sino do cliente).
 */
export const MODULOS_NOTIFICAVEIS: { chave: string; label: string }[] = [
  'dashboard',
  'cronograma',
  'fechamento',
  'financeiro',
  'contratos',
  'relatorio-fotografico',
  'relatorio-mensal',
  'projetos',
].map((chave) => ({ chave, label: MODULO_LABEL[chave] ?? chave }));

export const MENSAGEM_SEM_CLIENTE = 'Esta obra não tem cliente ativo vinculado.';
export const MENSAGEM_MODULOS_INVALIDOS =
  'Os módulos escolhidos não são válidos. Atualize a página e escolha novamente.';
export const MENSAGEM_OBRA_NAO_ENCONTRADA = 'Obra não encontrada. Atualize a página.';
export const MENSAGEM_FALHA_ENVIO = 'Não foi possível enviar o aviso. Tente novamente.';

/** "1 cliente", "2 clientes". */
export function descreverClientes(total: number): string {
  return total === 1 ? '1 cliente' : `${total} clientes`;
}
