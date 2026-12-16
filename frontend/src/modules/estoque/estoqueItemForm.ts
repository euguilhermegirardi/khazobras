import { z } from 'zod';
import type { EstoqueItem, EstoqueItemRequest } from '@/interfaces/estoque';
import { temCaractereDeControle } from '@/utils/documento';
import { ESTOQUE_NOME_MAX, ESTOQUE_UNIDADE_MAX } from './constants';

/** Espelha o validator de POST/PUT /obras/{obraId}/estoque/itens. O saldo não faz parte do formulário. */
export interface EstoqueItemFormValues {
  nome: string;
  unidade: string;
}

export type EstoqueItemCampo = keyof EstoqueItemFormValues;

export const ESTOQUE_ITEM_FORM_VAZIO: EstoqueItemFormValues = { nome: '', unidade: '' };

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const ESTOQUE_ITEM_CAMPOS_SERVIDOR: Record<string, EstoqueItemCampo> = {
  nome: 'nome',
  unidade: 'unidade',
};

/** Formulário ← resposta da API. */
export function toEstoqueItemFormValues(item: EstoqueItem): EstoqueItemFormValues {
  return { nome: item.nome, unidade: item.unidade };
}

export const estoqueItemFormSchema = z.object({ nome: z.string(), unidade: z.string() }).superRefine((v, ctx) => {
  const erro = (campo: EstoqueItemCampo, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });

  const nome = v.nome.trim();
  if (nome === '') erro('nome', 'Informe o nome do item.');
  else if (nome.length > ESTOQUE_NOME_MAX) erro('nome', `O nome aceita no máximo ${ESTOQUE_NOME_MAX} caracteres.`);
  else if (temCaractereDeControle(nome)) erro('nome', 'O nome contém caracteres inválidos.');

  const unidade = v.unidade.trim();
  if (unidade === '') erro('unidade', 'Informe a unidade (ex.: saco, kg, m²).');
  else if (unidade.length > ESTOQUE_UNIDADE_MAX)
    erro('unidade', `A unidade aceita no máximo ${ESTOQUE_UNIDADE_MAX} caracteres.`);
  else if (temCaractereDeControle(unidade)) erro('unidade', 'A unidade contém caracteres inválidos.');
});

/** Corpo do POST/PUT: textos aparados (o backend faz o mesmo). */
export function toEstoqueItemBody(v: EstoqueItemFormValues): EstoqueItemRequest {
  return { nome: v.nome.trim(), unidade: v.unidade.trim() };
}
