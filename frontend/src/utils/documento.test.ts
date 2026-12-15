import { describe, expect, it } from 'vitest';
import { documentoPlausivel, temCaractereDeControle } from './documento';

describe('documentoPlausivel', () => {
  it.each(['11122233344', '111.222.333-44', '12345678000195', '12.345.678/0001-95', '12 345 678 0001 95'])(
    'aceita CPF/CNPJ plausível: %s',
    (valor) => {
      expect(documentoPlausivel(valor)).toBe(true);
    },
  );

  it.each([
    ['vazio', ''],
    ['10 dígitos', '1234567890'],
    ['12 dígitos', '123456789012'],
    ['13 dígitos', '1234567890123'],
    ['15 dígitos', '123456789012345'],
    ['com letra', '1234567890a'],
    ['com parêntese', '(11)22233344'],
    ['só separadores', '.-/ '],
  ])('recusa %s', (_nome, valor) => {
    expect(documentoPlausivel(valor)).toBe(false);
  });

  it('tabulação e quebra de linha não contam como pontuação', () => {
    expect(documentoPlausivel('111\t222\t333\t44')).toBe(false);
    expect(documentoPlausivel('11122233344\n')).toBe(false);
  });

  it('não confere dígito verificador (só o formato)', () => {
    expect(documentoPlausivel('00000000000')).toBe(true);
  });
});

describe('temCaractereDeControle', () => {
  it.each([
    ['tabulação', 'a\tb'],
    ['quebra de linha', 'a\nb'],
    ['retorno', 'a\rb'],
    ['NUL', 'a\u0000b'],
    ['DEL', 'a\u007fb'],
  ])('detecta %s', (_nome, texto) => {
    expect(temCaractereDeControle(texto)).toBe(true);
  });

  it.each(['', 'Cimento Forte Ltda', 'Hidráulica & Cia (11) 3000-0004', 'Ação café çã ü'])(
    'aceita texto comum: %s',
    (texto) => {
      expect(temCaractereDeControle(texto)).toBe(false);
    },
  );
});
