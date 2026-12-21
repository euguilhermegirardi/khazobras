import { z } from 'zod';
import type { Obra, ObraRequest, ObraStatusRequest, ObraUpdateRequest } from '@/interfaces/obra';
import { isDataValida } from '@/utils/dates';
import { parseDecimal, VALOR_MAX } from '@/utils/decimal';
import { temCaractereDeControle } from '@/utils/documento';
import { OBRA_ENDERECO_MAX, OBRA_NOME_MAX, OBRA_STATUS_REQUEST } from './constants';

/**
 * Formulário de obra. Espelha o validator de POST/PUT /obras: nome 1..150, endereço até 255 (ambos sem caractere de
 * controle), valor > 0 com até 2 casas e cabendo em NUMERIC(14,2), datas opcionais com término >= início.
 * Campos como texto (é o que os inputs entregam); a conversão fica em `toObraBody`. Quem decide é o servidor.
 */
export interface ObraFormValues {
  nome: string;
  endereco: string;
  /** Texto em reais no padrão brasileiro: "1.500.000,00", "1500000,5" ou "1500000.50". */
  valorContratado: string;
  /** `yyyy-MM-dd` do `<input type="date">`; vazio = sem data. */
  dataInicio: string;
  dataPrevisaoTermino: string;
  /** Só vai no PUT; no cadastro a obra sempre nasce em andamento. */
  status: ObraStatusRequest;
}

export type ObraCampo = keyof ObraFormValues;

export const OBRA_FORM_VAZIO: ObraFormValues = {
  nome: '',
  endereco: '',
  valorContratado: '',
  dataInicio: '',
  dataPrevisaoTermino: '',
  status: 'em_andamento',
};

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const OBRA_CAMPOS_SERVIDOR: Record<string, ObraCampo> = {
  nome: 'nome',
  endereco: 'endereco',
  valorcontratado: 'valorContratado',
  datainicio: 'dataInicio',
  dataprevisaotermino: 'dataPrevisaoTermino',
  status: 'status',
};

// Milhar com ponto (1.500.000 ou 1.500.000,50): só vale se os grupos tiverem 3 dígitos.
const COM_MILHAR = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/;

/** Texto em reais -> número, só se for decimal com até 2 casas (aceita milhar com ponto); senão null. */
export function parseValorBR(texto: string): number | null {
  const limpo = texto.trim();
  return parseDecimal(COM_MILHAR.test(limpo) ? limpo.replaceAll('.', '') : limpo);
}

/** Valor da API no campo de texto, sem milhar: 1500000 -> "1500000,00". */
function toValorTexto(valor: number): string {
  return valor.toFixed(2).replace('.', ',');
}

/** Formulário ← resposta da API (null vira campo vazio). */
export function toObraFormValues(obra: Obra): ObraFormValues {
  return {
    nome: obra.nome,
    endereco: obra.endereco ?? '',
    valorContratado: toValorTexto(obra.valorContratado),
    dataInicio: obra.dataInicio ?? '',
    dataPrevisaoTermino: obra.dataPrevisaoTermino ?? '',
    status: OBRA_STATUS_REQUEST[obra.status],
  };
}

/** Aviso (não bloqueia): o novo valor digitado é menor que o contratado hoje. Só compara; o backend recalcula tudo. */
export function valorReduzido(atual: number, texto: string): boolean {
  const novo = parseValorBR(texto);
  return novo !== null && novo > 0 && novo < atual;
}

export const obraFormSchema = z
  .object({
    nome: z.string(),
    endereco: z.string(),
    valorContratado: z.string(),
    dataInicio: z.string(),
    dataPrevisaoTermino: z.string(),
    status: z.enum(['em_andamento', 'concluida', 'pausada']),
  })
  .superRefine((v, ctx) => {
    const erro = (campo: ObraCampo, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });

    const nome = v.nome.trim();
    if (nome === '') erro('nome', 'Informe o nome da obra.');
    else if (nome.length > OBRA_NOME_MAX) erro('nome', `O nome aceita no máximo ${OBRA_NOME_MAX} caracteres.`);
    else if (temCaractereDeControle(nome)) erro('nome', 'O nome contém caracteres inválidos.');

    const endereco = v.endereco.trim();
    if (endereco.length > OBRA_ENDERECO_MAX) {
      erro('endereco', `O endereço aceita no máximo ${OBRA_ENDERECO_MAX} caracteres.`);
    } else if (temCaractereDeControle(endereco)) erro('endereco', 'O endereço contém caracteres inválidos.');

    const valor = parseValorBR(v.valorContratado);
    if (valor === null)
      erro('valorContratado', 'Informe o valor contratado em reais (até 2 casas, ex.: 1.500.000,00).');
    else if (valor <= 0) erro('valorContratado', 'O valor contratado deve ser maior que zero.');
    else if (valor > VALOR_MAX) erro('valorContratado', 'O valor contratado excede o limite permitido.');

    const inicio = v.dataInicio.trim();
    const termino = v.dataPrevisaoTermino.trim();
    const inicioOk = inicio === '' || isDataValida(inicio);
    const terminoOk = termino === '' || isDataValida(termino);
    if (!inicioOk) erro('dataInicio', 'Informe uma data válida.');
    if (!terminoOk) erro('dataPrevisaoTermino', 'Informe uma data válida.');
    // yyyy-MM-dd compara em ordem alfabética igual à ordem das datas; igual é aceito.
    if (inicioOk && terminoOk && inicio !== '' && termino !== '' && termino < inicio) {
      erro('dataPrevisaoTermino', 'A previsão de término não pode ser anterior ao início.');
    }
  });

const vazioParaNull = (texto: string): string | null => {
  const aparado = texto.trim();
  return aparado === '' ? null : aparado;
};

/** Corpo do POST: textos aparados, vazio vira null, todos os campos sempre. Só chamar com valores já validados. */
export function toObraBody(v: ObraFormValues): ObraRequest {
  return {
    nome: v.nome.trim(),
    endereco: vazioParaNull(v.endereco),
    valorContratado: Number(parseValorBR(v.valorContratado)),
    dataInicio: vazioParaNull(v.dataInicio),
    dataPrevisaoTermino: vazioParaNull(v.dataPrevisaoTermino),
  };
}

/** Corpo do PUT: o do POST mais o `status` em snake_case. */
export function toObraUpdateBody(v: ObraFormValues): ObraUpdateRequest {
  return { ...toObraBody(v), status: v.status };
}
