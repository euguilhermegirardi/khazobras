import { describe, expect, it } from 'vitest';
import { EMPRESA_FORM_VAZIO, empresaFormSchema } from './empresaForm';

const base = { ...EMPRESA_FORM_VAZIO, nome: 'Khaz' };

const camposComErro = (valores: typeof base) =>
  (empresaFormSchema.safeParse(valores).error?.issues ?? []).map((i) => i.path[0]);

describe('empresaFormSchema (espelha SaveEmpresaRequestValidator)', () => {
  it('aceita CNPJ/CPF com ou sem pontuação e com espaços', () => {
    for (const cnpjCpf of ['12345678000195', '12.345.678/0001-95', '123.456.789-09', '12 345 678 0001 95']) {
      expect(camposComErro({ ...base, cnpjCpf })).toEqual([]);
    }
  });

  it('recusa quebra de linha e tabulação no meio do CNPJ/CPF (não são pontuação)', () => {
    for (const cnpjCpf of ['12345678\n000195', '12345678\r000195', '12345678\t000195']) {
      expect(camposComErro({ ...base, cnpjCpf })).toEqual(['cnpjCpf']);
    }
  });

  it('recusa e-mail com caractere de controle', () => {
    expect(camposComErro({ ...base, email: 'a@x.com\r\nBcc: b@x.com' })).toEqual(['email']);
    expect(camposComErro({ ...base, email: 'contato@khaz.com.br' })).toEqual([]);
  });
});
