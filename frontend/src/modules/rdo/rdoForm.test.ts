import { describe, expect, it } from 'vitest';
import { rdo } from '@/test/rdo';
import { CLIMA_DA_RESPOSTA, CLIMA_REQUEST, CONDICAO_DA_RESPOSTA, CONDICAO_REQUEST } from './constants';
import { validarPeriodo } from './filtros';
import {
  parseQuantidade,
  RDO_FORM_VAZIO,
  rdoFormSchema,
  separarErrosDeEquipe,
  somarEquipe,
  toRdoBody,
  toRdoFormValues,
  type RdoFormValues,
} from './rdoForm';

const HOJE = new Date(2026, 11, 20);

const valido = (over: Partial<RdoFormValues> = {}): RdoFormValues => ({
  ...RDO_FORM_VAZIO(HOJE),
  climaManha: 'sol',
  climaTarde: 'nublado',
  condicaoTrabalho: 'normal',
  servicosExecutados: 'Alvenaria.',
  ...over,
});

const erros = (v: RdoFormValues) => {
  const r = rdoFormSchema(HOJE).safeParse(v);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('rdo/constants - vocabulário', () => {
  it('request e resposta são inversos em clima e condição', () => {
    expect(CLIMA_REQUEST).toEqual({ Sol: 'sol', Nublado: 'nublado', Chuva: 'chuva', ChuvaForte: 'chuva_forte' });
    expect(CONDICAO_REQUEST).toEqual({ Normal: 'normal', Parcial: 'parcial', Paralisado: 'paralisado' });
    for (const [resposta, req] of Object.entries(CLIMA_REQUEST)) expect(CLIMA_DA_RESPOSTA[req as never]).toBe(resposta);
    for (const [resposta, req] of Object.entries(CONDICAO_REQUEST))
      expect(CONDICAO_DA_RESPOSTA[req as never]).toBe(resposta);
  });
});

describe('rdoForm - validação', () => {
  it('o formulário válido mínimo passa; o vazio acusa clima, condição e serviços (a data já vem preenchida)', () => {
    expect(erros(valido())).toEqual([]);
    expect(erros(RDO_FORM_VAZIO(HOJE))).toEqual([
      'climaManha: Informe o clima da manhã.',
      'climaTarde: Informe o clima da tarde.',
      'condicaoTrabalho: Informe a condição de trabalho.',
      'servicosExecutados: Descreva os serviços executados no dia.',
    ]);
  });

  it('data: hoje passa; amanhã, 31/02, anterior a 2000 e vazia não', () => {
    expect(erros(valido({ data: '2026-12-20' }))).toEqual([]);
    expect(erros(valido({ data: '2026-12-21' }))).toEqual(['data: A data não pode ser futura.']);
    expect(erros(valido({ data: '2026-02-31' }))).toEqual(['data: Informe uma data válida.']);
    expect(erros(valido({ data: '1999-12-31' }))).toEqual(['data: Informe uma data entre 2000 e 2100.']);
    expect(erros(valido({ data: '' }))).toEqual(['data: Informe a data do RDO.']);
  });

  it('serviços: só espaços é vazio; 4000 passa e 4001 não; quebra de linha passa; NUL e direção do texto não', () => {
    expect(erros(valido({ servicosExecutados: '   ' }))).toHaveLength(1);
    expect(erros(valido({ servicosExecutados: 'a'.repeat(4000) }))).toEqual([]);
    expect(erros(valido({ servicosExecutados: 'a'.repeat(4001) }))).toHaveLength(1);
    expect(erros(valido({ servicosExecutados: 'linha 1\n\tlinha 2' }))).toEqual([]);
    expect(erros(valido({ servicosExecutados: 'a\u0000b' }))).toHaveLength(1);
    expect(erros(valido({ servicosExecutados: 'a\u202Eb' }))).toHaveLength(1);
  });

  it('equipe: 30 passa e 31 não; função de uma linha só; quantidade inteira de 1 a 999', () => {
    const itens = (n: number) => Array.from({ length: n }, (_, i) => ({ funcao: `F${i}`, quantidade: '1' }));
    expect(erros(valido({ equipe: itens(30) }))).toEqual([]);
    expect(erros(valido({ equipe: itens(31) }))[0]).toBe('equipe: A equipe aceita no máximo 30 funções.');
    expect(erros(valido({ equipe: [{ funcao: 'a\nb', quantidade: '1' }] }))).toEqual([
      'equipe.0.funcao: A função contém caracteres inválidos.',
    ]);
    expect(erros(valido({ equipe: [{ funcao: 'x'.repeat(81), quantidade: '1' }] }))).toHaveLength(1);
    expect(erros(valido({ equipe: [{ funcao: 'x'.repeat(80), quantidade: '999' }] }))).toEqual([]);
    expect(erros(valido({ equipe: [{ funcao: 'x', quantidade: '1.5' }] }))).toHaveLength(1);
    expect(erros(valido({ equipe: [{ funcao: 'x', quantidade: '' }] }))).toHaveLength(1);
  });

  it('parseQuantidade e somarEquipe: linha inválida não entra na soma', () => {
    expect(parseQuantidade(' 12 ')).toBe(12);
    expect(parseQuantidade('0')).toBeNull();
    expect(parseQuantidade('1000')).toBeNull();
    expect(parseQuantidade('-1')).toBeNull();
    expect(
      somarEquipe([
        { funcao: 'a', quantidade: '3' },
        { funcao: 'b', quantidade: 'x' },
        { funcao: 'c', quantidade: '4' },
      ]),
    ).toBe(7);
  });
});

describe('rdoForm - conversões', () => {
  it('toRdoBody apara, converte quantidade em número e manda null nos opcionais vazios', () => {
    const body = toRdoBody(
      valido({
        equipe: [{ funcao: ' Pedreiro ', quantidade: ' 4 ' }],
        servicosExecutados: ' Alvenaria. ',
        ocorrencias: '   ',
        observacoes: ' Ok ',
      }),
    );
    expect(body).toEqual({
      data: '2026-12-20',
      climaManha: 'sol',
      climaTarde: 'nublado',
      condicaoTrabalho: 'normal',
      equipe: [{ funcao: 'Pedreiro', quantidade: 4 }],
      servicosExecutados: 'Alvenaria.',
      ocorrencias: null,
      observacoes: 'Ok',
    });
  });

  it('toRdoFormValues devolve o vocabulário do request e null como vazio', () => {
    const v = toRdoFormValues(rdo({ observacoes: null }));
    expect(v.climaManha).toBe('sol');
    expect(v.climaTarde).toBe('chuva_forte');
    expect(v.condicaoTrabalho).toBe('parcial');
    expect(v.observacoes).toBe('');
    expect(v.equipe).toEqual([
      { funcao: 'Pedreiro', quantidade: '4' },
      { funcao: 'Servente', quantidade: '2' },
    ]);
  });

  it('separarErrosDeEquipe leva Equipe[i].Campo para a linha e deixa o resto', () => {
    expect(
      separarErrosDeEquipe({
        'Equipe[0].Funcao': ['a'],
        'Equipe[2].Quantidade': ['b'],
        Equipe: ['c'],
        Data: ['d'],
      }),
    ).toEqual({ linhas: { 0: { funcao: 'a' }, 2: { quantidade: 'b' } }, resto: { Equipe: ['c'], Data: ['d'] } });
    expect(separarErrosDeEquipe(undefined)).toEqual({ linhas: {}, resto: {} });
  });
});

describe('rdo/filtros - validarPeriodo', () => {
  it('vazio e período correto passam; fim antes do início e ano fora de 2000–2100 não', () => {
    expect(validarPeriodo('', '')).toEqual({});
    expect(validarPeriodo('2026-12-01', '2026-12-01')).toEqual({});
    expect(validarPeriodo('2026-12-02', '2026-12-01')).toEqual({
      dataFim: 'A data final não pode ser anterior à inicial.',
    });
    expect(validarPeriodo('1999-01-01', '')).toEqual({ dataInicio: 'Informe uma data entre 2000 e 2100.' });
    expect(validarPeriodo('', '2101-01-01')).toEqual({ dataFim: 'Informe uma data entre 2000 e 2100.' });
  });
});
