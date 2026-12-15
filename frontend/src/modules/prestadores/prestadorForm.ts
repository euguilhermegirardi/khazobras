import { z } from 'zod';
import type { Prestador, PrestadorRequest } from '@/interfaces/prestadores';
import { parseDecimal, VALOR_MAX } from '@/utils/decimal';
import { temCaractereDeControle } from '@/utils/documento';
import { PRESTADOR_FUNCAO_MAX, PRESTADOR_NOME_MAX } from './constants';

/** Espelha o validator de POST/PUT /obras/{obraId}/prestadores. Campos como texto (é o que os inputs entregam). */
export interface PrestadorFormValues {
  nome: string;
  funcao: string;
  /** Texto digitado: "15000,50" ou "15000.50"; vazio = sem valor. */
  valorContrato: string;
}

export type PrestadorCampo = keyof PrestadorFormValues;

export const PRESTADOR_FORM_VAZIO: PrestadorFormValues = { nome: '', funcao: '', valorContrato: '' };

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const PRESTADOR_CAMPOS_SERVIDOR: Record<string, PrestadorCampo> = {
  nome: 'nome',
  funcao: 'funcao',
  valorcontrato: 'valorContrato',
};

/** Formulário ← resposta da API (null vira campo vazio; valor com vírgula decimal, sem separador de milhar). */
export function toPrestadorFormValues(p: Prestador): PrestadorFormValues {
  return {
    nome: p.nome,
    funcao: p.funcao ?? '',
    valorContrato: p.valorContrato === null ? '' : String(p.valorContrato).replace('.', ','),
  };
}

export const prestadorFormSchema = z
  .object({ nome: z.string(), funcao: z.string(), valorContrato: z.string() })
  .superRefine((v, ctx) => {
    const erro = (campo: PrestadorCampo, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });

    const nome = v.nome.trim();
    if (nome === '') erro('nome', 'Informe o nome do prestador.');
    else if (nome.length > PRESTADOR_NOME_MAX)
      erro('nome', `O nome aceita no máximo ${PRESTADOR_NOME_MAX} caracteres.`);
    else if (temCaractereDeControle(nome)) erro('nome', 'O nome contém caracteres inválidos.');

    const funcao = v.funcao.trim();
    if (funcao.length > PRESTADOR_FUNCAO_MAX)
      erro('funcao', `A função aceita no máximo ${PRESTADOR_FUNCAO_MAX} caracteres.`);
    else if (temCaractereDeControle(funcao)) erro('funcao', 'A função contém caracteres inválidos.');

    const valorTexto = v.valorContrato.trim();
    if (valorTexto !== '') {
      const valor = parseDecimal(valorTexto);
      if (valor === null)
        erro('valorContrato', 'Informe um valor de zero ou mais, com até 2 casas decimais (ex.: 15000,50).');
      else if (valor > VALOR_MAX) erro('valorContrato', 'O valor do contrato excede o limite permitido.');
    }
  });

const vazioParaNull = (texto: string): string | null => {
  const aparado = texto.trim();
  return aparado === '' ? null : aparado;
};

/** Corpo do POST/PUT: textos aparados, vazio vira null (o backend faz o mesmo), todos os campos sempre. */
export function toPrestadorBody(v: PrestadorFormValues): PrestadorRequest {
  return {
    nome: v.nome.trim(),
    funcao: vazioParaNull(v.funcao),
    valorContrato: v.valorContrato.trim() === '' ? null : parseDecimal(v.valorContrato),
  };
}

/** Soma dos valores de contrato (nulos não entram), em centavos inteiros para não acumular erro de ponto flutuante. Só exibição. */
export function somarContratos(prestadores: readonly Prestador[]): { total: number; comValor: number } {
  let centavos = 0;
  let comValor = 0;
  for (const p of prestadores) {
    if (p.valorContrato === null) continue;
    centavos += Math.round(p.valorContrato * 100);
    comValor += 1;
  }
  return { total: centavos / 100, comValor };
}
