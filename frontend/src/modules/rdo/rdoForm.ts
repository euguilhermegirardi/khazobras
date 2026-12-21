import { z } from 'zod';
import type { ClimaRequest, CondicaoTrabalhoRequest, Rdo, RdoRequest } from '@/interfaces/rdo';
import { isDataValida, toDateOnly } from '@/utils/dates';
import {
  CLIMA_REQUEST,
  CONDICAO_REQUEST,
  RDO_ANO_MAXIMO,
  RDO_ANO_MINIMO,
  RDO_EQUIPE_MAX,
  RDO_FUNCAO_MAX,
  RDO_OBSERVACOES_MAX,
  RDO_OCORRENCIAS_MAX,
  RDO_QUANTIDADE_MAX,
  RDO_SERVICOS_MAX,
} from './constants';

export interface RdoEquipeFormItem {
  funcao: string;
  /** Texto digitado; vira inteiro 1–999 no corpo. */
  quantidade: string;
}

/** Espelha o validator de POST/PUT /obras/{obraId}/rdo. Campos como texto (é o que os controles entregam). */
export interface RdoFormValues {
  /** `yyyy-MM-dd` do `<input type="date">`. */
  data: string;
  /** Vazio = ainda não escolhido (obrigatório). */
  climaManha: ClimaRequest | '';
  climaTarde: ClimaRequest | '';
  condicaoTrabalho: CondicaoTrabalhoRequest | '';
  equipe: RdoEquipeFormItem[];
  servicosExecutados: string;
  ocorrencias: string;
  observacoes: string;
}

/** Campos de primeiro nível (o erro de `equipe[i]` tem caminho próprio). */
export type RdoCampo = Exclude<keyof RdoFormValues, 'equipe'>;

/** Chave do servidor (minúscula) -> campo. `equipe` e o que não casar caem nos erros gerais. */
export const RDO_CAMPOS_SERVIDOR: Record<string, RdoCampo> = {
  data: 'data',
  climamanha: 'climaManha',
  climatarde: 'climaTarde',
  condicaotrabalho: 'condicaoTrabalho',
  servicosexecutados: 'servicosExecutados',
  ocorrencias: 'ocorrencias',
  observacoes: 'observacoes',
};

export const RDO_FORM_VAZIO = (hoje: Date): RdoFormValues => ({
  data: toDateOnly(hoje),
  climaManha: '',
  climaTarde: '',
  condicaoTrabalho: '',
  equipe: [],
  servicosExecutados: '',
  ocorrencias: '',
  observacoes: '',
});

/** Formulário ← detalhe da API (null vira campo vazio). */
export function toRdoFormValues(rdo: Rdo): RdoFormValues {
  return {
    data: rdo.data,
    climaManha: CLIMA_REQUEST[rdo.climaManha],
    climaTarde: CLIMA_REQUEST[rdo.climaTarde],
    condicaoTrabalho: CONDICAO_REQUEST[rdo.condicaoTrabalho],
    equipe: rdo.equipe.map((e) => ({ funcao: e.funcao, quantidade: String(e.quantidade) })),
    servicosExecutados: rdo.servicosExecutados,
    ocorrencias: rdo.ocorrencias ?? '',
    observacoes: rdo.observacoes ?? '',
  };
}

// Controle C0/C1 (menos \t \n \r) e DEL; direção do texto U+202A–202E e U+2066–2069: o backend recusa em texto longo.
// oxlint-disable-next-line no-control-regex -- a regra do backend recusa justamente estes caracteres
const TEXTO_INVALIDO = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F‪-‮⁦-⁩]/;
// A função é de uma linha: qualquer controle (inclusive \n e \t) é recusado.
// oxlint-disable-next-line no-control-regex -- idem
const FUNCAO_INVALIDA = /[\u0000-\u001F\u007F-\u009F‪-‮⁦-⁩]/;

const CLIMA_VALORES = new Set<string>(Object.values(CLIMA_REQUEST));
const CONDICAO_VALORES = new Set<string>(Object.values(CONDICAO_REQUEST));
const INTEIRO = /^\d+$/;

/** Quantidade digitada como inteiro 1–999, ou `null` se não for. */
export function parseQuantidade(texto: string): number | null {
  const aparado = texto.trim();
  if (!INTEIRO.test(aparado)) return null;
  const n = Number(aparado);
  return n >= 1 && n <= RDO_QUANTIDADE_MAX ? n : null;
}

/** Soma das quantidades válidas (linha incompleta ou inválida não entra): total mostrado ao vivo no formulário. */
export function somarEquipe(equipe: readonly RdoEquipeFormItem[]): number {
  return equipe.reduce((total, e) => total + (parseQuantidade(e.quantidade) ?? 0), 0);
}

// Os selects entregam o valor do request ou "" (ainda não escolhido); o "" é recusado no superRefine.
const CLIMA_CAMPO = z.enum(['', 'sol', 'nublado', 'chuva', 'chuva_forte']);
const CONDICAO_CAMPO = z.enum(['', 'normal', 'parcial', 'paralisado']);

const MENSAGEM_DATA_ANO = `Informe uma data entre ${RDO_ANO_MINIMO} e ${RDO_ANO_MAXIMO}.`;

/** `hoje` entra por parâmetro: a validação não pode depender do relógio de quando o módulo foi carregado. */
export const rdoFormSchema = (hoje: Date) =>
  z
    .object({
      data: z.string(),
      climaManha: CLIMA_CAMPO,
      climaTarde: CLIMA_CAMPO,
      condicaoTrabalho: CONDICAO_CAMPO,
      equipe: z.array(z.object({ funcao: z.string(), quantidade: z.string() })),
      servicosExecutados: z.string(),
      ocorrencias: z.string(),
      observacoes: z.string(),
    })
    .superRefine((v, ctx) => {
      const erro = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });

      if (v.data === '') erro(['data'], 'Informe a data do RDO.');
      else if (!isDataValida(v.data)) erro(['data'], 'Informe uma data válida.');
      else if (Number(v.data.slice(0, 4)) < RDO_ANO_MINIMO || Number(v.data.slice(0, 4)) > RDO_ANO_MAXIMO)
        erro(['data'], MENSAGEM_DATA_ANO);
      else if (v.data > toDateOnly(hoje)) erro(['data'], 'A data não pode ser futura.');

      if (!CLIMA_VALORES.has(v.climaManha)) erro(['climaManha'], 'Informe o clima da manhã.');
      if (!CLIMA_VALORES.has(v.climaTarde)) erro(['climaTarde'], 'Informe o clima da tarde.');
      if (!CONDICAO_VALORES.has(v.condicaoTrabalho)) erro(['condicaoTrabalho'], 'Informe a condição de trabalho.');

      if (v.equipe.length > RDO_EQUIPE_MAX) erro(['equipe'], `A equipe aceita no máximo ${RDO_EQUIPE_MAX} funções.`);
      const vistas = new Set<string>();
      v.equipe.forEach((e, i) => {
        const funcao = e.funcao.trim();
        if (funcao === '') erro(['equipe', i, 'funcao'], 'Informe a função.');
        else if (funcao.length > RDO_FUNCAO_MAX)
          erro(['equipe', i, 'funcao'], `A função aceita no máximo ${RDO_FUNCAO_MAX} caracteres.`);
        else if (FUNCAO_INVALIDA.test(funcao)) erro(['equipe', i, 'funcao'], 'A função contém caracteres inválidos.');
        else if (vistas.has(funcao.toLowerCase())) erro(['equipe', i, 'funcao'], 'Esta função já está na lista.');
        else vistas.add(funcao.toLowerCase());

        if (parseQuantidade(e.quantidade) === null)
          erro(['equipe', i, 'quantidade'], `Informe um número inteiro de 1 a ${RDO_QUANTIDADE_MAX}.`);
      });

      const servicos = v.servicosExecutados.trim();
      if (servicos === '') erro(['servicosExecutados'], 'Descreva os serviços executados no dia.');
      else if (servicos.length > RDO_SERVICOS_MAX)
        erro(['servicosExecutados'], `Os serviços aceitam no máximo ${RDO_SERVICOS_MAX} caracteres.`);
      else if (TEXTO_INVALIDO.test(servicos))
        erro(['servicosExecutados'], 'O texto contém caracteres de controle ou de direção do texto.');

      const ocorrencias = v.ocorrencias.trim();
      if (ocorrencias.length > RDO_OCORRENCIAS_MAX)
        erro(['ocorrencias'], `As ocorrências aceitam no máximo ${RDO_OCORRENCIAS_MAX} caracteres.`);
      else if (TEXTO_INVALIDO.test(ocorrencias))
        erro(['ocorrencias'], 'O texto contém caracteres de controle ou de direção do texto.');

      const observacoes = v.observacoes.trim();
      if (observacoes.length > RDO_OBSERVACOES_MAX)
        erro(['observacoes'], `As observações aceitam no máximo ${RDO_OBSERVACOES_MAX} caracteres.`);
      else if (TEXTO_INVALIDO.test(observacoes))
        erro(['observacoes'], 'O texto contém caracteres de controle ou de direção do texto.');
    });

const vazioParaNull = (texto: string): string | null => {
  const aparado = texto.trim();
  return aparado === '' ? null : aparado;
};

/** Corpo do POST/PUT: textos aparados, vazio vira null (o backend faz o mesmo), todos os campos sempre. */
export function toRdoBody(v: RdoFormValues): RdoRequest {
  return {
    data: v.data,
    climaManha: v.climaManha as ClimaRequest,
    climaTarde: v.climaTarde as ClimaRequest,
    condicaoTrabalho: v.condicaoTrabalho as CondicaoTrabalhoRequest,
    equipe: v.equipe.map((e) => ({ funcao: e.funcao.trim(), quantidade: parseQuantidade(e.quantidade) ?? 0 })),
    servicosExecutados: v.servicosExecutados.trim(),
    ocorrencias: vazioParaNull(v.ocorrencias),
    observacoes: vazioParaNull(v.observacoes),
  };
}

const EQUIPE_ITEM = /^equipe\[(\d+)\]\.(funcao|quantidade)$/;

export interface ErrosEquipeServidor {
  /** Índice da linha -> campo -> mensagem. */
  linhas: Record<number, Partial<Record<'funcao' | 'quantidade', string>>>;
  /** O que não é de uma linha (ex.: `Equipe` inteira) e não casou com campo nenhum. */
  resto: Record<string, string[]>;
}

/** Separa do 400 os erros `Equipe[i].Funcao|Quantidade` (por linha); o resto segue para `mapServerErrors`. */
export function separarErrosDeEquipe(fieldErrors: Record<string, string[]> | undefined): ErrosEquipeServidor {
  const linhas: ErrosEquipeServidor['linhas'] = {};
  const resto: Record<string, string[]> = {};
  for (const [chave, mensagens] of Object.entries(fieldErrors ?? {})) {
    const lista = Array.isArray(mensagens) ? mensagens : [];
    const casou = EQUIPE_ITEM.exec(chave.toLowerCase());
    if (casou) {
      const indice = Number(casou[1]);
      const campo = casou[2] as 'funcao' | 'quantidade';
      linhas[indice] = { ...linhas[indice], [campo]: lista.join(' ') };
    } else resto[chave] = lista;
  }
  return { linhas, resto };
}
