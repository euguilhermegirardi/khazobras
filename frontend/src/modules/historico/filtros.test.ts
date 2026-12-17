import { describe, expect, it } from 'vitest';
import { separarErros, validarPeriodo } from './filtros';

describe('validarPeriodo', () => {
  it('vazio é filtro ausente', () => {
    expect(validarPeriodo('', '')).toEqual({});
    expect(validarPeriodo('2026-12-01', '')).toEqual({});
    expect(validarPeriodo('', '2026-12-01')).toEqual({});
  });

  it('mesmo dia e ordem correta são válidos', () => {
    expect(validarPeriodo('2026-12-01', '2026-12-01')).toEqual({});
    expect(validarPeriodo('2026-12-01', '2026-12-31')).toEqual({});
  });

  it('Até anterior a De = erro em "ate"', () => {
    const erros = validarPeriodo('2026-12-10', '2026-12-09');
    expect(erros.ate).toMatch(/anterior/);
    expect(erros.de).toBeUndefined();
  });

  it.each([
    ['1999-12-31', '', 'de'],
    ['2101-01-01', '', 'de'],
    ['', '1999-12-31', 'ate'],
    ['', '2101-01-01', 'ate'],
  ] as const)('ano fora de 2000-2100 (%s / %s) = erro em %s', (de, ate, campo) => {
    const erros = validarPeriodo(de, ate);
    expect(erros[campo]).toMatch(/2000 e 2100/);
  });

  it('limites 2000-01-01 e 2100-12-31 são aceitos', () => {
    expect(validarPeriodo('2000-01-01', '2100-12-31')).toEqual({});
  });

  it('data inexistente (30/02) é erro', () => {
    expect(validarPeriodo('2026-02-30', '').de).toBeDefined();
  });
});

describe('separarErros', () => {
  it('busca, de e ate vão para o campo; o resto, para o alerta geral', () => {
    const { campos, gerais } = separarErros({
      busca: ['Busca longa.'],
      de: ['Data inválida.'],
      ate: ['Antes de De.'],
      paginacao: ['Página inválida.'],
      userId: ['GUID inválido.'],
    });
    expect(campos).toEqual({ busca: 'Busca longa.', de: 'Data inválida.', ate: 'Antes de De.' });
    expect(gerais).toEqual(['Página inválida.', 'GUID inválido.']);
  });

  it('ignora caixa da chave (Busca, DE)', () => {
    expect(separarErros({ Busca: ['x'], DE: ['y'] }).campos).toEqual({ busca: 'x', de: 'y' });
  });

  it('sem erros devolve vazio', () => {
    expect(separarErros(undefined)).toEqual({ campos: {}, gerais: [] });
  });

  it('chave "constructor" ou "__proto__" não vira campo', () => {
    const entrada = JSON.parse('{"constructor":["a"],"__proto__":["b"]}') as Record<string, string[]>;
    const { campos, gerais } = separarErros(entrada);
    expect(campos).toEqual({});
    expect(gerais.sort()).toEqual(['a', 'b']);
  });

  it('várias mensagens do mesmo campo são juntadas', () => {
    expect(separarErros({ busca: ['a.', 'b.'] }).campos.busca).toBe('a. b.');
  });
});
