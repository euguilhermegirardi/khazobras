import { isDataValida } from '@/utils/dates';
import { ANO_MAXIMO, ANO_MINIMO } from './constants';

export type CampoFiltro = 'busca' | 'de' | 'ate';

/** Todos os controles de filtro da tela. */
export type CampoFormulario = CampoFiltro | 'acao' | 'entidade';

export interface ErrosFiltro {
  de?: string;
  ate?: string;
}

const MENSAGEM_ANO = `Informe uma data entre ${ANO_MINIMO} e ${ANO_MAXIMO}.`;
const MENSAGEM_ORDEM = 'A data final não pode ser anterior à inicial.';

const dataAceita = (texto: string): boolean => {
  if (!isDataValida(texto)) return false;
  const ano = Number(texto.slice(0, 4));
  return ano >= ANO_MINIMO && ano <= ANO_MAXIMO;
};

/** Valida o período antes de chamar a API (mesmas regras do backend). Texto vazio = filtro ausente. */
export const validarPeriodo = (de: string, ate: string): ErrosFiltro => {
  const erros: ErrosFiltro = {};
  if (de && !dataAceita(de)) erros.de = MENSAGEM_ANO;
  if (ate && !dataAceita(ate)) erros.ate = MENSAGEM_ANO;
  if (!erros.de && !erros.ate && de && ate && ate < de) erros.ate = MENSAGEM_ORDEM;
  return erros;
};

const CAMPOS: Readonly<Record<string, CampoFiltro>> = { busca: 'busca', de: 'de', ate: 'ate' };

/**
 * Erros do 400 (`{ errors: { campo: [msg] } }`): `busca`, `de` e `ate` vão para o campo; o resto (`paginacao`, `acao`,
 * `entidade`, `userId`, chaves novas) vai para o alerta geral. Não herda do protótipo (`constructor`).
 */
export const separarErros = (
  fieldErrors: Record<string, string[]> | undefined,
): { campos: Partial<Record<CampoFiltro, string>>; gerais: string[] } => {
  const campos: Partial<Record<CampoFiltro, string>> = {};
  const gerais: string[] = [];
  for (const [chave, mensagens] of Object.entries(fieldErrors ?? {})) {
    const lista = Array.isArray(mensagens) ? mensagens : [];
    const minuscula = chave.toLowerCase();
    if (Object.hasOwn(CAMPOS, minuscula)) campos[CAMPOS[minuscula]!] = lista.join(' ');
    else gerais.push(...lista);
  }
  return { campos, gerais };
};
