import type { DetalheNo } from '@/interfaces/auditoria';
import { formatCurrency } from '@/utils/format';
import {
  DETALHE_CHAVES_MONETARIAS,
  DETALHE_CHAVE_LABEL,
  DETALHE_VALOR_LABEL,
  DETALHES_ITENS_MAX,
  DETALHES_PROFUNDIDADE_MAX,
  VALOR_OCULTO,
} from './constants';

const OMITIDO = 'Conteúdo omitido (muito aninhado)';

const isObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);

const rotuloDaChave = (chave: string): string =>
  Object.hasOwn(DETALHE_CHAVE_LABEL, chave) ? DETALHE_CHAVE_LABEL[chave]! : chave;

const textoDoValor = (chave: string, valor: string | number | boolean | null): string => {
  if (valor === null) return '—';
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (typeof valor === 'number') {
    return DETALHE_CHAVES_MONETARIAS.includes(chave) ? formatCurrency(valor) : String(valor);
  }
  return Object.hasOwn(DETALHE_VALOR_LABEL, valor) ? DETALHE_VALOR_LABEL[valor]! : valor;
};

/** Um valor qualquer do JSON como nó. `nivel` conta a partir de 1 (os campos da raiz). */
const montarNo = (chave: string, rotulo: string, id: string, valor: unknown, nivel: number): DetalheNo => {
  if (valor === VALOR_OCULTO) return { tipo: 'valor', id, rotulo, texto: 'Oculto', oculto: true };

  if (Array.isArray(valor) || isObjeto(valor)) {
    if (nivel >= DETALHES_PROFUNDIDADE_MAX) return { tipo: 'valor', id, rotulo, texto: OMITIDO, oculto: false };
    if (Array.isArray(valor)) {
      return { tipo: 'lista', id, rotulo, itens: montarItens(valor, id, nivel + 1) };
    }
    return { tipo: 'grupo', id, rotulo, filhos: montarCampos(valor, id, nivel + 1) };
  }

  if (typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean' || valor === null) {
    return { tipo: 'valor', id, rotulo, texto: textoDoValor(chave, valor), oculto: false };
  }
  // undefined / tipos que JSON não produz: nunca renderizar "[object ...]".
  return { tipo: 'valor', id, rotulo, texto: '—', oculto: false };
};

const montarCampos = (objeto: Record<string, unknown>, idPai: string, nivel: number): DetalheNo[] =>
  Object.entries(objeto)
    .slice(0, DETALHES_ITENS_MAX)
    .map(([chave, valor], i) => montarNo(chave, rotuloDaChave(chave), `${idPai}/${i}`, valor, nivel));

const montarItens = (lista: unknown[], idPai: string, nivel: number): DetalheNo[] =>
  lista.slice(0, DETALHES_ITENS_MAX).map((valor, i) => montarNo('', `Item ${i + 1}`, `${idPai}/${i}`, valor, nivel));

/**
 * `detalhes` de um registro (objeto JSON, array ou null) como árvore para o diálogo: rótulo em português nas chaves
 * conhecidas, "***" como "Oculto", no máximo 6 níveis e 100 itens por nível. Raiz que não é objeto nem array
 * (o backend já devolve `null` nesses casos) e objeto vazio resultam em lista vazia. Nada aqui produz HTML.
 */
export const montarDetalhes = (detalhes: unknown): DetalheNo[] => {
  if (Array.isArray(detalhes)) return montarItens(detalhes, 'd', 1);
  if (isObjeto(detalhes)) return montarCampos(detalhes, 'd', 1);
  return [];
};
