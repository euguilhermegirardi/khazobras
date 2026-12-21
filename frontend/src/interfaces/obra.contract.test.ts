import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  OBRA_CLIENTE_MAX,
  OBRA_ENDERECO_MAX,
  OBRA_NOME_MAX,
  OBRA_STATUS_DA_RESPOSTA,
  OBRA_STATUS_REQUEST,
} from '@/modules/obras/constants';
import { OBRA_FORM_VAZIO, toObraBody, toObraUpdateBody } from '@/modules/obras/obraForm';
import { AURORA, obra } from '@/test/obrasAdmin';
import { VALOR_MAX } from '@/utils/decimal';
import type { Obra, ObraStatus } from './obra';

/** Contrato entre o front (interfaces + constantes de obras) e o backend (DTOs, validator e serviço de obras). */
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const lerBackend = (caminho: string) => readFileSync(resolve(RAIZ, 'backend/src', caminho), 'utf8');

interface MockObras {
  'GET /obras': { totalItems: number; pageIndex: number; pageSize: number; items: Obra[] };
  'POST /obras': { status: number; body: Obra };
  'PUT /obras/*': Obra;
}
const mockCaptura = JSON.parse(readFileSync(resolve(RAIZ, 'frontend/e2e/mocks/obras-admin.json'), 'utf8')) as MockObras;

const response = lerBackend('KhazObras.Application/Dtos/Obras/ObraResponse.cs');
const create = lerBackend('KhazObras.Application/Dtos/Obras/CreateObraRequest.cs');
const update = lerBackend('KhazObras.Application/Dtos/Obras/UpdateObraRequest.cs');
const validator = lerBackend('KhazObras.Application/Validators/CreateObraRequestValidator.cs');
const servico = lerBackend('KhazObras.Application/Services/ObraService.cs');
const enumStatus = lerBackend('KhazObras.Domain/Enums/ObraStatus.cs');

/** Parâmetros de um `record X(Tipo Nome, ...)`: [["Guid","Id"], ...]. */
const parametros = (fonte: string): [string, string][] => {
  const corpo = /record\s+\w+\(([\s\S]*?)\)\s*(?::[^;]*)?;/.exec(fonte)?.[1] ?? '';
  return corpo
    .split(',')
    .map((p) => (p.split('=')[0] ?? '').trim().split(/\s+/)) // ignora o valor padrão (`= null`)
    .filter((p) => p.length === 2)
    .map(([tipo, nome]) => [tipo as string, nome as string]);
};
const camel = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const nomes = (fonte: string) => parametros(fonte).map(([, nome]) => camel(nome));

describe('Obras - contrato com o backend', () => {
  it('a resposta tem os campos do ObraResponse, na mesma grafia (camelCase)', () => {
    expect(nomes(response)).toEqual([
      'id',
      'nome',
      'endereco',
      'valorContratado',
      'dataInicio',
      'dataPrevisaoTermino',
      'status',
      'createdAt',
      'clienteNome',
    ]);
    expect(Object.keys(AURORA).sort()).toEqual([...nomes(response)].sort());
  });

  it('anuláveis da resposta: endereço, cliente e as duas datas aceitam null; o resto não', () => {
    const anulaveis = parametros(response)
      .filter(([tipo]) => tipo.endsWith('?'))
      .map(([, nome]) => camel(nome))
      .sort();
    expect(anulaveis).toEqual(['clienteNome', 'dataInicio', 'dataPrevisaoTermino', 'endereco']);
    const semOpcionais: Obra = obra({ endereco: null, dataInicio: null, dataPrevisaoTermino: null, clienteNome: null });
    expect(semOpcionais.endereco).toBeNull();
    expect(semOpcionais.clienteNome).toBeNull();
  });

  it('tipos da resposta: valor decimal, datas DateOnly, status string', () => {
    const tipos = Object.fromEntries(parametros(response).map(([tipo, nome]) => [camel(nome), tipo]));
    expect(tipos.valorContratado).toBe('decimal');
    expect(tipos.dataInicio).toBe('DateOnly?');
    expect(tipos.dataPrevisaoTermino).toBe('DateOnly?');
    expect(tipos.status).toBe('string');
    expect(typeof AURORA.valorContratado).toBe('number');
    expect(AURORA.dataInicio).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('o corpo do POST tem os campos do CreateObraRequest, sem status', () => {
    const campos = ['clienteNome', 'dataInicio', 'dataPrevisaoTermino', 'endereco', 'nome', 'valorContratado'];
    expect(nomes(create).sort()).toEqual(campos);
    expect(Object.keys(toObraBody({ ...OBRA_FORM_VAZIO, nome: 'x', valorContratado: '1' })).sort()).toEqual(campos);
  });

  it('o corpo do PUT tem os campos do UpdateObraRequest (os do POST mais status)', () => {
    const campos = [
      'clienteNome',
      'dataInicio',
      'dataPrevisaoTermino',
      'endereco',
      'nome',
      'status',
      'valorContratado',
    ];
    expect(nomes(update).sort()).toEqual(campos);
    expect(Object.keys(toObraUpdateBody({ ...OBRA_FORM_VAZIO, nome: 'x', valorContratado: '1' })).sort()).toEqual(
      campos,
    );
  });

  it('o front não manda id, createdAt nem updatedAt no corpo', () => {
    for (const fonte of [create, update]) {
      expect(nomes(fonte)).not.toContain('id');
      expect(nomes(fonte)).not.toContain('createdAt');
      expect(nomes(fonte)).not.toContain('updatedAt');
    }
  });

  it('limites do formulário são os do validator: nome 150, endereço 255, valor NUMERIC(14,2)', () => {
    expect(OBRA_NOME_MAX).toBe(Number(/RuleFor\(x => x\.Nome\)[\s\S]*?MaximumLength\((\d+)\)/.exec(validator)?.[1]));
    expect(OBRA_ENDERECO_MAX).toBe(
      Number(/RuleFor\(x => x\.Endereco\)[\s\S]*?MaximumLength\((\d+)\)/.exec(validator)?.[1]),
    );
    expect(OBRA_CLIENTE_MAX).toBe(Number(/x\.ClienteNome\)[\s\S]*?Length <= (\d+)/.exec(validator)?.[1]));
    const [, precisao, escala] = /PrecisionScale\((\d+),\s*(\d+)/.exec(validator) ?? [];
    const inteiros = Number(precisao) - Number(escala);
    expect(VALOR_MAX).toBe(Number(`${'9'.repeat(inteiros)}.${'9'.repeat(Number(escala))}`));
    expect(validator).toMatch(/GreaterThan\(0\)/);
  });

  it('o status do request é o snake_case que o serviço aceita; a resposta é o nome do enum em PascalCase', () => {
    const aceitos = [...servico.matchAll(/case\s+"(\w+)":/g)].map((m) => m[1]).sort();
    expect(aceitos).toEqual(Object.values(OBRA_STATUS_REQUEST).sort());

    const membros = [...enumStatus.matchAll(/\b(EmAndamento|Concluida|Pausada)\b/g)].map((m) => m[1]);
    expect([...new Set(membros)].sort()).toEqual(Object.keys(OBRA_STATUS_REQUEST).sort());

    for (const [leitura, escrita] of Object.entries(OBRA_STATUS_REQUEST)) {
      expect(OBRA_STATUS_DA_RESPOSTA[escrita as keyof typeof OBRA_STATUS_DA_RESPOSTA]).toBe(leitura);
    }
  });
});

describe('Obras - o mock de captura segue o contrato', () => {
  const chaves = nomes(response).sort();
  const statusValidos: ObraStatus[] = ['EmAndamento', 'Concluida', 'Pausada'];

  it('cada obra da lista e o corpo do POST/PUT têm exatamente os campos do ObraResponse', () => {
    for (const item of mockCaptura['GET /obras'].items) expect(Object.keys(item).sort()).toEqual(chaves);
    expect(Object.keys(mockCaptura['POST /obras'].body).sort()).toEqual(chaves);
    expect(Object.keys(mockCaptura['PUT /obras/*']).sort()).toEqual(chaves);
  });

  it('status em PascalCase, datas yyyy-MM-dd ou null, POST responde 201 em andamento', () => {
    const todas = [...mockCaptura['GET /obras'].items, mockCaptura['POST /obras'].body, mockCaptura['PUT /obras/*']];
    for (const o of todas) {
      expect(statusValidos).toContain(o.status);
      for (const d of [o.dataInicio, o.dataPrevisaoTermino]) {
        expect(d === null || /^\d{4}-\d{2}-\d{2}$/.test(d)).toBe(true);
      }
      expect(typeof o.valorContratado).toBe('number');
    }
    expect(mockCaptura['POST /obras'].status).toBe(201);
    expect(mockCaptura['POST /obras'].body.status).toBe('EmAndamento');
  });

  it('a lista paginada tem o envelope { totalItems, pageIndex, pageSize, items }', () => {
    expect(Object.keys(mockCaptura['GET /obras']).sort()).toEqual(['items', 'pageIndex', 'pageSize', 'totalItems']);
  });
});
