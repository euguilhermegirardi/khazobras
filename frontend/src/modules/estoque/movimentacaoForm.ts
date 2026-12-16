import { z } from 'zod';
import type { EstoqueMovimentacaoRequest, EstoqueMovimentacaoTipoRequest } from '@/interfaces/estoque';
import { isDataValida, toDateOnly } from '@/utils/dates';
import { parseDecimal } from '@/utils/decimal';
import { MOVIMENTACAO_DATA_MIN, QUANTIDADE_MAX } from './constants';

/** Espelha o validator de POST .../movimentacoes. Campos como texto (é o que os inputs entregam). */
export interface MovimentacaoFormValues {
  tipo: EstoqueMovimentacaoTipoRequest;
  /** Texto digitado: "25,5" ou "25.5". */
  quantidade: string;
  /** "yyyy-MM-dd". */
  data: string;
}

export type MovimentacaoCampo = keyof MovimentacaoFormValues;

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const MOVIMENTACAO_CAMPOS_SERVIDOR: Record<string, MovimentacaoCampo> = {
  tipo: 'tipo',
  quantidade: 'quantidade',
  data: 'data',
};

/** Valores iniciais: entrada, sem quantidade, hoje no fuso local. */
export function movimentacaoFormVazio(): MovimentacaoFormValues {
  return { tipo: 'entrada', quantidade: '', data: toDateOnly(new Date()) };
}

export const movimentacaoFormSchema = z
  .object({ tipo: z.enum(['entrada', 'saida']), quantidade: z.string(), data: z.string() })
  .superRefine((v, ctx) => {
    const erro = (campo: MovimentacaoCampo, message: string) =>
      ctx.addIssue({ code: 'custom', path: [campo], message });

    const quantidadeTexto = v.quantidade.trim();
    if (quantidadeTexto === '') erro('quantidade', 'Informe a quantidade.');
    else {
      const quantidade = parseDecimal(quantidadeTexto);
      if (quantidade === null)
        erro('quantidade', 'Informe um número maior que zero, com até 2 casas decimais (ex.: 25,5).');
      else if (quantidade <= 0) erro('quantidade', 'A quantidade deve ser maior que zero.');
      else if (quantidade > QUANTIDADE_MAX) erro('quantidade', 'A quantidade excede o limite permitido.');
    }

    if (v.data === '') erro('data', 'Informe a data da movimentação.');
    else if (!isDataValida(v.data)) erro('data', 'Informe uma data válida.');
    else if (v.data < MOVIMENTACAO_DATA_MIN) erro('data', 'A data não pode ser anterior a 01/01/2000.');
    else if (v.data > toDateOnly(new Date())) erro('data', 'A data não pode ser futura.');
  });

/** Corpo do POST (a quantidade já validada pelo schema). */
export function toMovimentacaoBody(v: MovimentacaoFormValues): EstoqueMovimentacaoRequest {
  return { tipo: v.tipo, quantidade: parseDecimal(v.quantidade) ?? 0, data: v.data };
}
