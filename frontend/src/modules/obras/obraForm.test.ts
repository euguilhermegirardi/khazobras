import { describe, expect, it } from 'vitest';
import { OBRA_STATUS_DA_RESPOSTA, OBRA_STATUS_REQUEST } from './constants';
import { obraFormSchema, OBRA_FORM_VAZIO, parseValorBR, toObraUpdateBody, valorReduzido } from './obraForm';

describe('mapa do status', () => {
  it('leitura PascalCase <-> escrita snake_case, nos dois sentidos', () => {
    expect(OBRA_STATUS_REQUEST).toEqual({
      EmAndamento: 'em_andamento',
      Concluida: 'concluida',
      Pausada: 'pausada',
    });
    for (const [leitura, escrita] of Object.entries(OBRA_STATUS_REQUEST)) {
      expect(OBRA_STATUS_DA_RESPOSTA[escrita as keyof typeof OBRA_STATUS_DA_RESPOSTA]).toBe(leitura);
    }
  });
});

describe('parseValorBR', () => {
  it.each([
    ['1.500.000,00', 1500000],
    ['1.500.000', 1500000],
    ['1500000,5', 1500000.5],
    ['1500000.50', 1500000.5],
    ['  99,9 ', 99.9],
  ])('aceita %s', (texto, esperado) => {
    expect(parseValorBR(texto)).toBe(esperado);
  });

  it.each(['', 'abc', '1,234', '1.5000,00', '-5', '10,'])('recusa "%s"', (texto) => {
    expect(parseValorBR(texto)).toBeNull();
  });
});

describe('valorReduzido', () => {
  it('só avisa quando o valor digitado é válido e menor que o atual', () => {
    expect(valorReduzido(1000, '999,99')).toBe(true);
    expect(valorReduzido(1000, '1000')).toBe(false);
    expect(valorReduzido(1000, '2.000')).toBe(false);
    expect(valorReduzido(1000, '')).toBe(false);
  });
});

describe('obraFormSchema', () => {
  const valido = { ...OBRA_FORM_VAZIO, nome: 'Casa', valorContratado: '100' };

  it('aceita o mínimo e término igual ao início', () => {
    expect(obraFormSchema.safeParse(valido).success).toBe(true);
    expect(
      obraFormSchema.safeParse({ ...valido, dataInicio: '2026-01-10', dataPrevisaoTermino: '2026-01-10' }).success,
    ).toBe(true);
  });

  it('recusa valor acima de NUMERIC(14,2), data inexistente e nome longo', () => {
    expect(obraFormSchema.safeParse({ ...valido, valorContratado: '1.000.000.000.000,00' }).success).toBe(false);
    expect(obraFormSchema.safeParse({ ...valido, dataInicio: '2026-02-31' }).success).toBe(false);
    expect(obraFormSchema.safeParse({ ...valido, nome: 'a'.repeat(151) }).success).toBe(false);
    expect(obraFormSchema.safeParse({ ...valido, endereco: 'a'.repeat(256) }).success).toBe(false);
  });
});

describe('toObraUpdateBody', () => {
  it('apara textos, vazio vira null e o status segue em snake_case', () => {
    expect(
      toObraUpdateBody({ ...OBRA_FORM_VAZIO, nome: ' Casa ', valorContratado: '10,5', status: 'concluida' }),
    ).toEqual({
      nome: 'Casa',
      endereco: null,
      valorContratado: 10.5,
      dataInicio: null,
      dataPrevisaoTermino: null,
      clienteNome: null,
      status: 'concluida',
    });
  });
});
