import { z } from 'zod';
import type { EquipeMembro, EquipeRequest, EquipeStatusRequest } from '@/interfaces/administracao';
import { parseDecimal } from '@/utils/decimal';
import {
  EQUIPE_CONTATO_MAX,
  EQUIPE_FUNCAO_MAX,
  EQUIPE_NOME_MAX,
  EQUIPE_STATUS_PARA_REQUEST,
  EQUIPE_VALOR_DIARIA_MAX,
} from './constants';

/** Espelha o validator de POST/PUT /equipe. `valorDiaria` fica como texto digitado ("200,50"). */
export interface EquipeFormValues {
  nome: string;
  funcao: string;
  contato: string;
  valorDiaria: string;
  status: EquipeStatusRequest;
}

export type EquipeCampo = keyof EquipeFormValues;

export const EQUIPE_FORM_VAZIO: EquipeFormValues = {
  nome: '',
  funcao: '',
  contato: '',
  valorDiaria: '',
  status: 'ativo',
};

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const EQUIPE_CAMPOS_SERVIDOR: Record<string, EquipeCampo> = {
  nome: 'nome',
  funcao: 'funcao',
  contato: 'contato',
  valordiaria: 'valorDiaria',
  status: 'status',
};

function temCaractereDeControle(texto: string): boolean {
  return Array.from(texto).some((c) => {
    const codigo = c.charCodeAt(0);
    return codigo < 32 || codigo === 127;
  });
}

/** 200 -> "200,00" (campo de edição em pt-BR). */
function valorParaCampo(valor: number | null): string {
  return valor === null ? '' : valor.toFixed(2).replace('.', ',');
}

/** Formulário ← resposta da API. */
export function toEquipeFormValues(m: EquipeMembro): EquipeFormValues {
  return {
    nome: m.nome,
    funcao: m.funcao ?? '',
    contato: m.contato ?? '',
    valorDiaria: valorParaCampo(m.valorDiaria),
    status: EQUIPE_STATUS_PARA_REQUEST[m.status],
  };
}

export const equipeFormSchema = z
  .object({
    nome: z.string(),
    funcao: z.string(),
    contato: z.string(),
    valorDiaria: z.string(),
    status: z.enum(['ativo', 'inativo']),
  })
  .superRefine((v, ctx) => {
    const erro = (campo: EquipeCampo, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });

    const nome = v.nome.trim();
    if (nome === '') erro('nome', 'Informe o nome.');
    else if (nome.length > EQUIPE_NOME_MAX) erro('nome', `O nome aceita no máximo ${EQUIPE_NOME_MAX} caracteres.`);
    else if (temCaractereDeControle(nome)) erro('nome', 'O nome contém caracteres inválidos.');

    const funcao = v.funcao.trim();
    if (funcao.length > EQUIPE_FUNCAO_MAX) erro('funcao', `A função aceita no máximo ${EQUIPE_FUNCAO_MAX} caracteres.`);
    else if (temCaractereDeControle(funcao)) erro('funcao', 'A função contém caracteres inválidos.');

    const contato = v.contato.trim();
    if (contato.length > EQUIPE_CONTATO_MAX)
      erro('contato', `O contato aceita no máximo ${EQUIPE_CONTATO_MAX} caracteres.`);
    else if (temCaractereDeControle(contato)) erro('contato', 'O contato contém caracteres inválidos.');

    if (v.valorDiaria.trim() !== '') {
      const valor = parseDecimal(v.valorDiaria);
      if (valor === null) erro('valorDiaria', 'Informe um valor de 0 em diante, com até 2 casas (ex.: 200,50).');
      else if (valor > EQUIPE_VALOR_DIARIA_MAX) erro('valorDiaria', 'Valor acima do limite aceito.');
    }
  });

const vazioParaNull = (texto: string): string | null => {
  const aparado = texto.trim();
  return aparado === '' ? null : aparado;
};

/** Corpo do POST/PUT: textos aparados, vazio vira null, valor em número (a regra de dinheiro é do backend). */
export function toEquipeBody(v: EquipeFormValues): EquipeRequest {
  return {
    nome: v.nome.trim(),
    funcao: vazioParaNull(v.funcao),
    contato: vazioParaNull(v.contato),
    valorDiaria: parseDecimal(v.valorDiaria),
    status: v.status,
  };
}
