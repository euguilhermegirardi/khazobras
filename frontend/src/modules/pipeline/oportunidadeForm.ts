import { z } from 'zod';
import type { Oportunidade, OportunidadeRequest } from '@/interfaces/pipeline';
import { parseDecimal, VALOR_MAX } from '@/utils/decimal';
import { temCaractereDeControle } from '@/utils/documento';
import { ETAPA_OPCOES, etapaParaRequest, PIPELINE_NOME_MAX, PROBABILIDADE_MAX } from './constants';

/** Espelha o validator de POST/PUT /pipeline. Campos como texto (é o que os inputs entregam). */
export interface OportunidadeFormValues {
  nomeClientePotencial: string;
  /** Texto digitado: "150000,50" ou "150000.50"; vazio = sem valor. */
  valorEstimado: string;
  /** Texto digitado: "60" ou "62,5"; vazio = sem probabilidade. */
  probabilidade: string;
  /** Valor do request; vazio só quando a oportunidade antiga tem etapa fora da lista (o usuário precisa escolher). */
  etapaFunil: string;
}

export type OportunidadeCampo = keyof OportunidadeFormValues;

/** Nova oportunidade começa em "lead" (a API exige a etapa; a escolha é da tela). */
export const OPORTUNIDADE_FORM_VAZIO: OportunidadeFormValues = {
  nomeClientePotencial: '',
  valorEstimado: '',
  probabilidade: '',
  etapaFunil: 'lead',
};

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const OPORTUNIDADE_CAMPOS_SERVIDOR: Record<string, OportunidadeCampo> = {
  nomeclientepotencial: 'nomeClientePotencial',
  valorestimado: 'valorEstimado',
  probabilidade: 'probabilidade',
  etapafunil: 'etapaFunil',
};

const numeroParaTexto = (n: number | null): string => (n === null ? '' : String(n).replace('.', ','));

/** Formulário ← resposta da API (null vira campo vazio; vírgula decimal, sem separador de milhar). */
export function toOportunidadeFormValues(o: Oportunidade): OportunidadeFormValues {
  return {
    nomeClientePotencial: o.nomeClientePotencial,
    valorEstimado: numeroParaTexto(o.valorEstimado),
    probabilidade: numeroParaTexto(o.probabilidade),
    etapaFunil: etapaParaRequest(o.etapaFunil) ?? '',
  };
}

export const oportunidadeFormSchema = z
  .object({
    nomeClientePotencial: z.string(),
    valorEstimado: z.string(),
    probabilidade: z.string(),
    etapaFunil: z.string(),
  })
  .superRefine((v, ctx) => {
    const erro = (campo: OportunidadeCampo, message: string) =>
      ctx.addIssue({ code: 'custom', path: [campo], message });

    const nome = v.nomeClientePotencial.trim();
    if (nome === '') erro('nomeClientePotencial', 'Informe o nome do cliente potencial.');
    else if (nome.length > PIPELINE_NOME_MAX)
      erro('nomeClientePotencial', `O nome aceita no máximo ${PIPELINE_NOME_MAX} caracteres.`);
    else if (temCaractereDeControle(nome)) erro('nomeClientePotencial', 'O nome contém caracteres inválidos.');

    const valorTexto = v.valorEstimado.trim();
    if (valorTexto !== '') {
      const valor = parseDecimal(valorTexto);
      if (valor === null)
        erro('valorEstimado', 'Informe um valor de zero ou mais, com até 2 casas decimais (ex.: 150000,50).');
      else if (valor > VALOR_MAX) erro('valorEstimado', 'O valor estimado excede o limite permitido.');
    }

    const probabilidadeTexto = v.probabilidade.trim();
    if (probabilidadeTexto !== '') {
      const probabilidade = parseDecimal(probabilidadeTexto);
      if (probabilidade === null)
        erro('probabilidade', 'Informe um número de 0 a 100, com até 2 casas decimais (ex.: 60 ou 62,5).');
      else if (probabilidade > PROBABILIDADE_MAX) erro('probabilidade', 'A probabilidade vai de 0 a 100.');
    }

    if (!ETAPA_OPCOES.some((e) => e.value === v.etapaFunil)) erro('etapaFunil', 'Escolha a etapa do funil.');
  });

/** Corpo do POST/PUT (já validado pelo schema): nome aparado, vazio vira null, todos os campos sempre. */
export function toOportunidadeBody(v: OportunidadeFormValues): OportunidadeRequest {
  const etapa = etapaParaRequest(v.etapaFunil) ?? 'lead';
  return {
    nomeClientePotencial: v.nomeClientePotencial.trim(),
    valorEstimado: v.valorEstimado.trim() === '' ? null : parseDecimal(v.valorEstimado),
    probabilidade: v.probabilidade.trim() === '' ? null : parseDecimal(v.probabilidade),
    etapaFunil: etapa,
  };
}

/** Corpo para mover de etapa: o PUT é substituição completa, então reenvia nome, valor e probabilidade atuais. */
export function toMoverBody(o: Oportunidade, etapaFunil: OportunidadeRequest['etapaFunil']): OportunidadeRequest {
  return {
    nomeClientePotencial: o.nomeClientePotencial,
    valorEstimado: o.valorEstimado,
    probabilidade: o.probabilidade,
    etapaFunil,
  };
}
