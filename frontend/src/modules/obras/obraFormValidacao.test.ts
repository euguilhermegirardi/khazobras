import { describe, expect, it } from 'vitest';
import { obra } from '@/test/obrasAdmin';
import { OBRA_STATUS_OPCOES } from './constants';
import {
  OBRA_FORM_VAZIO,
  obraFormSchema,
  parseValorBR,
  toObraBody,
  toObraFormValues,
  toObraUpdateBody,
  valorReduzido,
  type ObraFormValues,
} from './obraForm';

/** Regras do formulário de obra espelhando o validator do backend (CreateObraRequestValidator / UpdateObraRequestValidator). */
const valido: ObraFormValues = { ...OBRA_FORM_VAZIO, nome: 'Casa Nova', valorContratado: '100' };

/** Primeira mensagem de erro do campo (ou undefined se o campo está ok). */
function erroDo(campo: keyof ObraFormValues, over: Partial<ObraFormValues>): string | undefined {
  const resultado = obraFormSchema.safeParse({ ...valido, ...over });
  if (resultado.success) return undefined;
  return resultado.error.issues.find((i) => i.path[0] === campo)?.message;
}

describe('valor contratado: formatos aceitos viram o número certo', () => {
  it.each([
    ['1.500.000,00', 1500000],
    ['1500000,5', 1500000.5],
    ['1500000.50', 1500000.5],
    ['1500000', 1500000],
    ['0,01', 0.01],
    ['999.999.999.999,99', 999_999_999_999.99],
  ])('"%s" vai no corpo como %d', (texto, esperado) => {
    expect(erroDo('valorContratado', { valorContratado: texto })).toBeUndefined();
    expect(toObraBody({ ...valido, valorContratado: texto }).valorContratado).toBe(esperado);
    expect(typeof toObraBody({ ...valido, valorContratado: texto }).valorContratado).toBe('number');
  });
});

describe('valor contratado: rejeições', () => {
  it.each([
    ['abc', /Informe o valor contratado/],
    ['', /Informe o valor contratado/],
    ['   ', /Informe o valor contratado/],
    ['-10', /Informe o valor contratado/],
    ['R$ 100', /Informe o valor contratado/],
    ['1e5', /Informe o valor contratado/],
    ['10,555', /Informe o valor contratado/],
    ['1,5,5', /Informe o valor contratado/],
    ['0', /maior que zero/],
    ['0,00', /maior que zero/],
    ['1.000.000.000.000,00', /excede o limite/],
    ['1000000000000', /excede o limite/],
    ['999.999.999.999,995', /Informe o valor contratado/],
  ])('"%s" é recusado', (texto, mensagem) => {
    const erro = erroDo('valorContratado', { valorContratado: texto });
    expect(erro).toBeDefined();
    expect(erro).toMatch(mensagem);
  });

  it('mais de 2 casas nunca chega ao corpo como número arredondado', () => {
    expect(parseValorBR('10,555')).toBeNull();
    expect(parseValorBR('10.5555')).toBeNull();
  });
});

describe('nome', () => {
  it('vazio e só espaços: obrigatório', () => {
    expect(erroDo('nome', { nome: '' })).toBe('Informe o nome da obra.');
    expect(erroDo('nome', { nome: '    ' })).toBe('Informe o nome da obra.');
  });

  it('150 caracteres passa; 151 não', () => {
    expect(erroDo('nome', { nome: 'a'.repeat(150) })).toBeUndefined();
    expect(erroDo('nome', { nome: 'a'.repeat(151) })).toMatch(/no máximo 150/);
  });

  it('espaços nas pontas não contam para o limite (o corpo vai aparado)', () => {
    const nome = `  ${'a'.repeat(150)}  `;
    expect(erroDo('nome', { nome })).toBeUndefined();
    expect(toObraBody({ ...valido, nome }).nome).toHaveLength(150);
  });

  it.each(['Casa\u0000Silva', 'Casa\u0007', 'Casa\u007fSilva', 'Casa\nSilva', 'Casa\tSilva'])(
    'caractere de controle em %j é recusado',
    (nome) => {
      expect(erroDo('nome', { nome })).toMatch(/caracteres inválidos/);
    },
  );

  it('acentos, emoji e símbolos comuns passam', () => {
    expect(erroDo('nome', { nome: 'Edifício São João – Torre 2 (fase B) #1' })).toBeUndefined();
  });
});

describe('endereço', () => {
  it('opcional: vazio vira null no corpo', () => {
    expect(erroDo('endereco', { endereco: '' })).toBeUndefined();
    expect(toObraBody({ ...valido, endereco: '   ' }).endereco).toBeNull();
  });

  it('255 passa; 256 não', () => {
    expect(erroDo('endereco', { endereco: 'e'.repeat(255) })).toBeUndefined();
    expect(erroDo('endereco', { endereco: 'e'.repeat(256) })).toMatch(/no máximo 255/);
  });

  it('caractere de controle é recusado', () => {
    expect(erroDo('endereco', { endereco: 'Rua A\u0000' })).toMatch(/caracteres inválidos/);
  });
});

describe('cliente (nome do contratante)', () => {
  it('opcional: vazio ou só espaços vira null no corpo', () => {
    expect(erroDo('clienteNome', { clienteNome: '' })).toBeUndefined();
    expect(erroDo('clienteNome', { clienteNome: '   ' })).toBeUndefined();
    expect(toObraBody({ ...valido, clienteNome: '   ' }).clienteNome).toBeNull();
  });

  it('apara os espaços e aceita acentos', () => {
    expect(toObraBody({ ...valido, clienteNome: '  José d’Ávila  ' }).clienteNome).toBe('José d’Ávila');
  });

  it('150 passa (depois de aparar); 151 não', () => {
    expect(erroDo('clienteNome', { clienteNome: 'c'.repeat(150) })).toBeUndefined();
    expect(erroDo('clienteNome', { clienteNome: ` ${'c'.repeat(150)} ` })).toBeUndefined();
    expect(erroDo('clienteNome', { clienteNome: 'c'.repeat(151) })).toMatch(/no máximo 150/);
  });

  it.each([
    ['quebra de linha', 'Maria\nSouza'],
    ['tabulação', 'Maria\tSouza'],
    ['NUL', 'Maria\u0000'],
    ['controle C1', 'Maria\u0085'],
    ['U+200E', 'Maria\u200E'],
    ['U+200F', 'Maria\u200F'],
    ['U+061C', 'Maria\u061C'],
    ['U+202A', 'Maria\u202A'],
    ['U+202E', 'Maria\u202E'],
    ['U+2066', 'Maria\u2066'],
    ['U+2069', 'Maria\u2069'],
  ])('%s é recusado', (_nome, texto) => {
    expect(erroDo('clienteNome', { clienteNome: texto })).toMatch(/caracteres inválidos/);
  });
});

describe('datas', () => {
  it('as duas vazias: ok, e vão como null', () => {
    const corpo = toObraBody(valido);
    expect(corpo.dataInicio).toBeNull();
    expect(corpo.dataPrevisaoTermino).toBeNull();
  });

  it('só uma das datas: ok', () => {
    expect(obraFormSchema.safeParse({ ...valido, dataInicio: '2026-05-10' }).success).toBe(true);
    expect(obraFormSchema.safeParse({ ...valido, dataPrevisaoTermino: '2026-05-10' }).success).toBe(true);
  });

  it('término anterior ao início: erro no campo do término; igual: ok', () => {
    expect(erroDo('dataPrevisaoTermino', { dataInicio: '2026-05-10', dataPrevisaoTermino: '2026-05-09' })).toBe(
      'A previsão de término não pode ser anterior ao início.',
    );
    expect(
      erroDo('dataPrevisaoTermino', { dataInicio: '2026-05-10', dataPrevisaoTermino: '2026-05-10' }),
    ).toBeUndefined();
    expect(
      erroDo('dataPrevisaoTermino', { dataInicio: '2026-05-10', dataPrevisaoTermino: '2027-01-01' }),
    ).toBeUndefined();
  });

  it('virada de ano e de mês compara como datas, não como texto solto', () => {
    expect(
      erroDo('dataPrevisaoTermino', { dataInicio: '2026-12-31', dataPrevisaoTermino: '2027-01-01' }),
    ).toBeUndefined();
    expect(
      erroDo('dataPrevisaoTermino', { dataInicio: '2027-01-01', dataPrevisaoTermino: '2026-12-31' }),
    ).toBeDefined();
  });

  it('data inexistente é recusada no campo certo', () => {
    expect(erroDo('dataInicio', { dataInicio: '2026-02-31' })).toBe('Informe uma data válida.');
    expect(erroDo('dataPrevisaoTermino', { dataPrevisaoTermino: '2026-13-01' })).toBe('Informe uma data válida.');
    expect(erroDo('dataInicio', { dataInicio: '10/01/2026' })).toBe('Informe uma data válida.');
  });

  it('ano bissexto: 29/02 só existe em ano bissexto', () => {
    expect(erroDo('dataInicio', { dataInicio: '2028-02-29' })).toBeUndefined();
    expect(erroDo('dataInicio', { dataInicio: '2027-02-29' })).toBeDefined();
  });

  it('as datas vão no corpo como yyyy-MM-dd, sem hora nem fuso', () => {
    const corpo = toObraBody({ ...valido, dataInicio: '2026-03-01', dataPrevisaoTermino: '2026-12-15' });
    expect(corpo.dataInicio).toBe('2026-03-01');
    expect(corpo.dataPrevisaoTermino).toBe('2026-12-15');
  });
});

describe('corpo do POST e do PUT', () => {
  const completo: ObraFormValues = {
    nome: '  Casa Nova ',
    endereco: ' Rua A, 1 ',
    valorContratado: '1.500.000,00',
    dataInicio: '2026-03-01',
    dataPrevisaoTermino: '2026-12-15',
    clienteNome: '  Maria Souza ',
    status: 'pausada',
  };

  it('POST: exatamente os seis campos do CreateObraRequest, sem status', () => {
    const corpo = toObraBody(completo);
    expect(Object.keys(corpo).sort()).toEqual([
      'clienteNome',
      'dataInicio',
      'dataPrevisaoTermino',
      'endereco',
      'nome',
      'valorContratado',
    ]);
    expect(corpo).toEqual({
      nome: 'Casa Nova',
      endereco: 'Rua A, 1',
      valorContratado: 1500000,
      dataInicio: '2026-03-01',
      dataPrevisaoTermino: '2026-12-15',
      clienteNome: 'Maria Souza',
    });
  });

  it('PUT: os seis campos mais status em snake_case', () => {
    const corpo = toObraUpdateBody(completo);
    expect(Object.keys(corpo).sort()).toEqual([
      'clienteNome',
      'dataInicio',
      'dataPrevisaoTermino',
      'endereco',
      'nome',
      'status',
      'valorContratado',
    ]);
    expect(corpo.status).toBe('pausada');
  });

  it.each(['', '   '])('cliente vazio ("%s") vai como null explícito no POST e no PUT', (texto) => {
    expect(toObraBody({ ...completo, clienteNome: texto }).clienteNome).toBeNull();
    expect(toObraUpdateBody({ ...completo, clienteNome: texto })).toHaveProperty('clienteNome', null);
  });

  it.each(['em_andamento', 'concluida', 'pausada'] as const)(
    'PUT leva o status "%s" como está no formulário',
    (status) => {
      expect(toObraUpdateBody({ ...completo, status }).status).toBe(status);
    },
  );

  it('o schema recusa status fora do enum do request (PascalCase da resposta não vale)', () => {
    expect(obraFormSchema.safeParse({ ...valido, status: 'EmAndamento' }).success).toBe(false);
    expect(obraFormSchema.safeParse({ ...valido, status: 'cancelada' }).success).toBe(false);
  });
});

describe('formulário preenchido a partir da resposta da API', () => {
  it.each([
    ['EmAndamento', 'em_andamento'],
    ['Concluida', 'concluida'],
    ['Pausada', 'pausada'],
  ] as const)('status %s abre como %s', (leitura, escrita) => {
    expect(toObraFormValues(obra({ status: leitura })).status).toBe(escrita);
  });

  it('nulos viram campos vazios e o valor vira texto com 2 casas, que o próprio formulário aceita de volta', () => {
    const valores = toObraFormValues(
      obra({ endereco: null, dataInicio: null, dataPrevisaoTermino: null, valorContratado: 1234.5 }),
    );
    expect(valores).toMatchObject({
      endereco: '',
      dataInicio: '',
      dataPrevisaoTermino: '',
      valorContratado: '1234,50',
    });
    expect(obraFormSchema.safeParse(valores).success).toBe(true);
    expect(toObraUpdateBody(valores)).toMatchObject({ endereco: null, dataInicio: null, valorContratado: 1234.5 });
  });

  it('cliente: valor atual vai ao formulário e null vira vazio', () => {
    expect(toObraFormValues(obra({ clienteNome: 'Maria Souza' })).clienteNome).toBe('Maria Souza');
    expect(toObraFormValues(obra({ clienteNome: null })).clienteNome).toBe('');
  });

  it('o select de situação oferece exatamente os três valores do backend', () => {
    expect(OBRA_STATUS_OPCOES.map((o) => o.value).sort()).toEqual(['concluida', 'em_andamento', 'pausada']);
  });
});

describe('aviso de redução do valor', () => {
  it('só quando o novo valor é válido e estritamente menor', () => {
    expect(valorReduzido(1500000, '1.499.999,99')).toBe(true);
    expect(valorReduzido(1500000, '1.500.000,00')).toBe(false);
    expect(valorReduzido(1500000, '1.500.000,01')).toBe(false);
    expect(valorReduzido(1500000, 'abc')).toBe(false);
    expect(valorReduzido(1500000, '0')).toBe(false);
    expect(valorReduzido(1500000, '-1')).toBe(false);
    expect(valorReduzido(1500000, '')).toBe(false);
  });
});
