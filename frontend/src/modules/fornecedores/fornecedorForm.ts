import { z } from 'zod';
import type { Fornecedor, FornecedorRequest } from '@/interfaces/fornecedores';
import { documentoPlausivel, temCaractereDeControle } from '@/utils/documento';
import {
  FORNECEDOR_CATEGORIA_MAX,
  FORNECEDOR_CNPJ_CPF_MAX,
  FORNECEDOR_CONTATO_MAX,
  FORNECEDOR_NOME_MAX,
} from './constants';

/** Espelha o validator de POST/PUT /fornecedores. A situação é um select ("ativo" | "inativo"); vai como booleano. */
export interface FornecedorFormValues {
  nome: string;
  cnpjCpf: string;
  contato: string;
  categoria: string;
  situacao: 'ativo' | 'inativo';
}

export type FornecedorCampo = keyof FornecedorFormValues;

export const FORNECEDOR_FORM_VAZIO: FornecedorFormValues = {
  nome: '',
  cnpjCpf: '',
  contato: '',
  categoria: '',
  situacao: 'ativo',
};

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const FORNECEDOR_CAMPOS_SERVIDOR: Record<string, FornecedorCampo> = {
  nome: 'nome',
  cnpjcpf: 'cnpjCpf',
  contato: 'contato',
  categoria: 'categoria',
  ativo: 'situacao',
};

/** Formulário ← resposta da API (null vira campo vazio). */
export function toFornecedorFormValues(f: Fornecedor): FornecedorFormValues {
  return {
    nome: f.nome,
    cnpjCpf: f.cnpjCpf ?? '',
    contato: f.contato ?? '',
    categoria: f.categoria ?? '',
    situacao: f.ativo ? 'ativo' : 'inativo',
  };
}

export const fornecedorFormSchema = z
  .object({
    nome: z.string(),
    cnpjCpf: z.string(),
    contato: z.string(),
    categoria: z.string(),
    situacao: z.enum(['ativo', 'inativo']),
  })
  .superRefine((v, ctx) => {
    const erro = (campo: FornecedorCampo, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });

    const nome = v.nome.trim();
    if (nome === '') erro('nome', 'Informe o nome do fornecedor.');
    else if (nome.length > FORNECEDOR_NOME_MAX)
      erro('nome', `O nome aceita no máximo ${FORNECEDOR_NOME_MAX} caracteres.`);
    else if (temCaractereDeControle(nome)) erro('nome', 'O nome contém caracteres inválidos.');

    const documento = v.cnpjCpf.trim();
    if (documento !== '') {
      if (documento.length > FORNECEDOR_CNPJ_CPF_MAX)
        erro('cnpjCpf', `Aceita no máximo ${FORNECEDOR_CNPJ_CPF_MAX} caracteres.`);
      else if (!documentoPlausivel(documento)) erro('cnpjCpf', 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).');
    }

    const contato = v.contato.trim();
    if (contato.length > FORNECEDOR_CONTATO_MAX)
      erro('contato', `O contato aceita no máximo ${FORNECEDOR_CONTATO_MAX} caracteres.`);
    else if (temCaractereDeControle(contato)) erro('contato', 'O contato contém caracteres inválidos.');

    const categoria = v.categoria.trim();
    if (categoria.length > FORNECEDOR_CATEGORIA_MAX)
      erro('categoria', `A categoria aceita no máximo ${FORNECEDOR_CATEGORIA_MAX} caracteres.`);
    else if (temCaractereDeControle(categoria)) erro('categoria', 'A categoria contém caracteres inválidos.');
  });

const vazioParaNull = (texto: string): string | null => {
  const aparado = texto.trim();
  return aparado === '' ? null : aparado;
};

/** Corpo do POST/PUT: textos aparados, vazio vira null (o backend faz o mesmo), todos os campos sempre. */
export function toFornecedorBody(v: FornecedorFormValues): FornecedorRequest {
  return {
    nome: v.nome.trim(),
    cnpjCpf: vazioParaNull(v.cnpjCpf),
    contato: vazioParaNull(v.contato),
    categoria: vazioParaNull(v.categoria),
    ativo: v.situacao === 'ativo',
  };
}
