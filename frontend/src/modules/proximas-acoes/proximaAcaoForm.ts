import { z } from 'zod';
import type { ProximaAcao, ProximaAcaoRequest, ProximaAcaoStatusRequest } from '@/interfaces/proximasAcoes';
import { isDataValida } from '@/utils/dates';
import { temCaractereDeControle } from '@/utils/documento';
import {
  ACAO_DESCRICAO_MAX,
  ACAO_RESPONSAVEL_MAX,
  PRAZO_MAXIMO,
  PRAZO_MINIMO,
  STATUS_OPCOES,
  statusParaRequest,
} from './constants';

/** Espelha o validator de POST/PUT /obras/{obraId}/proximas-acoes. Campos como texto (é o que os inputs entregam). */
export interface ProximaAcaoFormValues {
  descricao: string;
  /** Vazio = sem responsável. */
  responsavel: string;
  /** "yyyy-MM-dd" do `input type=date`; vazio = sem prazo. */
  prazo: string;
  /** Valor do request. */
  status: string;
}

export type ProximaAcaoCampo = keyof ProximaAcaoFormValues;

/** Nova ação começa pendente (o backend também assume `pendente` por padrão). */
export const PROXIMA_ACAO_FORM_VAZIO: ProximaAcaoFormValues = {
  descricao: '',
  responsavel: '',
  prazo: '',
  status: 'pendente',
};

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const PROXIMA_ACAO_CAMPOS_SERVIDOR: Record<string, ProximaAcaoCampo> = {
  descricao: 'descricao',
  responsavel: 'responsavel',
  prazo: 'prazo',
  status: 'status',
};

/** Formulário ← resposta da API (null vira campo vazio). */
export function toProximaAcaoFormValues(a: ProximaAcao): ProximaAcaoFormValues {
  return {
    descricao: a.descricao,
    responsavel: a.responsavel ?? '',
    prazo: a.prazo ?? '',
    status: statusParaRequest(a.status),
  };
}

export const proximaAcaoFormSchema = z
  .object({
    descricao: z.string(),
    responsavel: z.string(),
    prazo: z.string(),
    status: z.string(),
  })
  .superRefine((v, ctx) => {
    const erro = (campo: ProximaAcaoCampo, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });

    const descricao = v.descricao.trim();
    if (descricao === '') erro('descricao', 'Informe a descrição da ação.');
    else if (descricao.length > ACAO_DESCRICAO_MAX)
      erro('descricao', `A descrição aceita no máximo ${ACAO_DESCRICAO_MAX} caracteres.`);
    else if (temCaractereDeControle(descricao)) erro('descricao', 'A descrição contém caracteres inválidos.');

    const responsavel = v.responsavel.trim();
    if (responsavel.length > ACAO_RESPONSAVEL_MAX)
      erro('responsavel', `O responsável aceita no máximo ${ACAO_RESPONSAVEL_MAX} caracteres.`);
    else if (temCaractereDeControle(responsavel)) erro('responsavel', 'O responsável contém caracteres inválidos.');

    // Prazo no passado é aceito (registrar algo já vencido); só a faixa de 2000 a 2100 vale.
    const prazo = v.prazo.trim();
    if (prazo !== '') {
      if (!isDataValida(prazo)) erro('prazo', 'Informe uma data válida.');
      else if (prazo < PRAZO_MINIMO || prazo > PRAZO_MAXIMO) erro('prazo', 'O prazo deve estar entre 2000 e 2100.');
    }

    if (!STATUS_OPCOES.some((s) => s.value === v.status)) erro('status', 'Escolha o status.');
  });

/** Corpo do POST/PUT (já validado pelo schema): texto aparado, vazio vira null, todos os campos sempre. */
export function toProximaAcaoBody(v: ProximaAcaoFormValues): ProximaAcaoRequest {
  const status = STATUS_OPCOES.find((s) => s.value === v.status)?.value ?? 'pendente';
  return {
    descricao: v.descricao.trim(),
    responsavel: v.responsavel.trim() === '' ? null : v.responsavel.trim(),
    prazo: v.prazo.trim() === '' ? null : v.prazo.trim(),
    status,
  };
}

/** Corpo para trocar só o status: o PUT é substituição completa, então reenvia descrição, responsável e prazo atuais. */
export function toStatusBody(a: ProximaAcao, status: ProximaAcaoStatusRequest): ProximaAcaoRequest {
  return { descricao: a.descricao, responsavel: a.responsavel, prazo: a.prazo, status };
}
