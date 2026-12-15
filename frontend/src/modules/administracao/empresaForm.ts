import { z } from 'zod';
import type { Empresa, EmpresaRequest } from '@/interfaces/administracao';
import {
  EMPRESA_CNPJ_CPF_MAX,
  EMPRESA_CREA_MAX,
  EMPRESA_EMAIL_MAX,
  EMPRESA_ENDERECO_MAX,
  EMPRESA_ENGENHEIRO_MAX,
  EMPRESA_NOME_MAX,
  EMPRESA_TELEFONE_MAX,
} from './constants';

/** Espelha o validator de PUT /empresa (nome obrigatório; o resto opcional; sem caracteres de controle). */
export interface EmpresaFormValues {
  nome: string;
  cnpjCpf: string;
  engenheiroResponsavel: string;
  crea: string;
  telefone: string;
  email: string;
  endereco: string;
}

export type EmpresaCampo = keyof EmpresaFormValues;

export const EMPRESA_FORM_VAZIO: EmpresaFormValues = {
  nome: '',
  cnpjCpf: '',
  engenheiroResponsavel: '',
  crea: '',
  telefone: '',
  email: '',
  endereco: '',
};

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const EMPRESA_CAMPOS_SERVIDOR: Record<string, EmpresaCampo> = {
  nome: 'nome',
  cnpjcpf: 'cnpjCpf',
  engenheiroresponsavel: 'engenheiroResponsavel',
  crea: 'crea',
  telefone: 'telefone',
  email: 'email',
  endereco: 'endereco',
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+$/;
// Espaço literal (não \s): quebra de linha e tabulação não são pontuação (espelha o backend).
const SEPARADORES_DOCUMENTO = /[.\-/ ]/g;

/** Quebra de linha, NUL e demais controles (C0 e DEL): o backend os recusa em todos os textos. */
function temCaractereDeControle(texto: string): boolean {
  return Array.from(texto).some((c) => {
    const codigo = c.charCodeAt(0);
    return codigo < 32 || codigo === 127;
  });
}

/** Formulário ← resposta da API (null vira campo vazio). */
export function toEmpresaFormValues(e: Empresa): EmpresaFormValues {
  return {
    nome: e.nome,
    cnpjCpf: e.cnpjCpf ?? '',
    engenheiroResponsavel: e.engenheiroResponsavel ?? '',
    crea: e.crea ?? '',
    telefone: e.telefone ?? '',
    email: e.email ?? '',
    endereco: e.endereco ?? '',
  };
}

const TEXTOS_OPCIONAIS: { campo: Exclude<EmpresaCampo, 'nome' | 'cnpjCpf' | 'email'>; max: number; rotulo: string }[] =
  [
    { campo: 'engenheiroResponsavel', max: EMPRESA_ENGENHEIRO_MAX, rotulo: 'O engenheiro responsável' },
    { campo: 'crea', max: EMPRESA_CREA_MAX, rotulo: 'O CREA' },
    { campo: 'telefone', max: EMPRESA_TELEFONE_MAX, rotulo: 'O telefone' },
    { campo: 'endereco', max: EMPRESA_ENDERECO_MAX, rotulo: 'O endereço' },
  ];

export const empresaFormSchema = z
  .object({
    nome: z.string(),
    cnpjCpf: z.string(),
    engenheiroResponsavel: z.string(),
    crea: z.string(),
    telefone: z.string(),
    email: z.string(),
    endereco: z.string(),
  })
  .superRefine((v, ctx) => {
    const erro = (campo: EmpresaCampo, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });

    const nome = v.nome.trim();
    if (nome === '') erro('nome', 'Informe o nome da empresa.');
    else if (nome.length > EMPRESA_NOME_MAX) erro('nome', `O nome aceita no máximo ${EMPRESA_NOME_MAX} caracteres.`);
    else if (temCaractereDeControle(nome)) erro('nome', 'O nome contém caracteres inválidos.');

    const documento = v.cnpjCpf.trim();
    if (documento !== '') {
      const digitos = documento.replace(SEPARADORES_DOCUMENTO, '');
      if (documento.length > EMPRESA_CNPJ_CPF_MAX)
        erro('cnpjCpf', `Aceita no máximo ${EMPRESA_CNPJ_CPF_MAX} caracteres.`);
      else if (!/^\d+$/.test(digitos) || (digitos.length !== 11 && digitos.length !== 14))
        erro('cnpjCpf', 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).');
    }

    const email = v.email.trim();
    if (email !== '') {
      if (!EMAIL_REGEX.test(email)) erro('email', 'E-mail inválido.');
      else if (email.length > EMPRESA_EMAIL_MAX)
        erro('email', `O e-mail aceita no máximo ${EMPRESA_EMAIL_MAX} caracteres.`);
      else if (temCaractereDeControle(email)) erro('email', 'O e-mail contém caracteres inválidos.');
    }

    for (const { campo, max, rotulo } of TEXTOS_OPCIONAIS) {
      const texto = v[campo].trim();
      if (texto.length > max) erro(campo, `${rotulo} aceita no máximo ${max} caracteres.`);
      else if (temCaractereDeControle(texto)) erro(campo, 'Há caracteres inválidos neste campo.');
    }
  });

const vazioParaNull = (texto: string): string | null => {
  const aparado = texto.trim();
  return aparado === '' ? null : aparado;
};

/** Corpo do PUT: textos aparados, campo vazio vira null (o backend faz o mesmo). */
export function toEmpresaBody(v: EmpresaFormValues): EmpresaRequest {
  return {
    nome: v.nome.trim(),
    cnpjCpf: vazioParaNull(v.cnpjCpf),
    engenheiroResponsavel: vazioParaNull(v.engenheiroResponsavel),
    crea: vazioParaNull(v.crea),
    telefone: vazioParaNull(v.telefone),
    email: vazioParaNull(v.email),
    endereco: vazioParaNull(v.endereco),
  };
}
