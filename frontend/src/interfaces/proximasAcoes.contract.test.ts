import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ACAO_BUSCA_MAX,
  ACAO_DESCRICAO_MAX,
  ACAO_RESPONSAVEL_MAX,
  ACOES_TETO,
  PRAZO_MAXIMO,
  PRAZO_MINIMO,
  STATUS_OPCOES,
  statusParaRequest,
} from '@/modules/proximas-acoes/constants';
import { acao } from '@/test/proximasAcoes';
import type { ProximaAcao, ProximaAcaoRequest, ProximaAcaoStatus, ProximaAcaoStatusRequest } from './proximasAcoes';

/** Contrato entre o front (interfaces + constantes do módulo) e o backend (DTOs e validators das próximas ações). */
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const lerBackend = (caminho: string) => readFileSync(resolve(RAIZ, 'backend/src', caminho), 'utf8');

const validators = lerBackend('KhazObras.Application/Validators/ProximaAcaoValidators.cs');
const response = lerBackend('KhazObras.Application/Dtos/ProximasAcoes/ProximaAcaoResponse.cs');
const create = lerBackend('KhazObras.Application/Dtos/ProximasAcoes/CreateProximaAcaoRequest.cs');
const update = lerBackend('KhazObras.Application/Dtos/ProximasAcoes/UpdateProximaAcaoRequest.cs');
const entidade = lerBackend('KhazObras.Domain/Entities/ProximaAcao.cs');

const numero = (fonte: string, nome: string) => Number(new RegExp(`${nome}\\s*=\\s*(\\d+)`).exec(fonte)?.[1]);
const data = (fonte: string, nome: string) => {
  const m = new RegExp(`${nome}\\s*=\\s*new\\(\\s*(\\d+),\\s*(\\d+),\\s*(\\d+)\\s*\\)`).exec(fonte);
  return m ? `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}` : undefined;
};
/** Parâmetros de um `record X(Tipo Nome, ...)`: [["Guid","Id"], ...]. */
const parametros = (fonte: string): [string, string][] => {
  const corpo = /record\s+\w+\(([\s\S]*?)\)\s*(?::|;)/.exec(fonte)?.[1] ?? '';
  return corpo
    .split(',')
    .map((p) => p.trim().split(/\s+/))
    .filter((p) => p.length === 2)
    .map(([tipo, nome]) => [tipo as string, nome as string]);
};
const camel = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

describe('Próximas ações - contrato com o backend', () => {
  it('os limites do front são os do validator (descrição 300, responsável 120, busca 150) e o teto da lista é 500', () => {
    expect(ACAO_DESCRICAO_MAX).toBe(numero(validators, 'DescricaoMaxima'));
    expect(ACAO_RESPONSAVEL_MAX).toBe(numero(validators, 'ResponsavelMaximo'));
    expect(ACAO_BUSCA_MAX).toBe(numero(validators, 'BuscaMaxima'));
    expect(ACOES_TETO).toBe(500);
  });

  it('a faixa do prazo é a do validator (2000-01-01 a 2100-12-31)', () => {
    expect(PRAZO_MINIMO).toBe(data(validators, 'PrazoMinimo'));
    expect(PRAZO_MAXIMO).toBe(data(validators, 'PrazoMaximo'));
  });

  it('a resposta tem os mesmos campos do ProximaAcaoResponse (nome em camelCase)', () => {
    const esperados = parametros(response).map(([, nome]) => camel(nome));
    expect(esperados).toEqual([
      'id',
      'obraId',
      'descricao',
      'responsavel',
      'prazo',
      'status',
      'atrasada',
      'createdAt',
      'updatedAt',
    ]);
    expect(Object.keys(acao()).sort()).toEqual([...esperados].sort());
  });

  it('tipos anuláveis da resposta: responsável e prazo aceitam null; o resto não', () => {
    const anulaveis = parametros(response)
      .filter(([tipo]) => tipo.endsWith('?'))
      .map(([, nome]) => camel(nome))
      .sort();
    expect(anulaveis).toEqual(['prazo', 'responsavel']);
    const semAnulavel: ProximaAcao = acao({ responsavel: null, prazo: null });
    expect(semAnulavel.responsavel).toBeNull();
    expect(semAnulavel.prazo).toBeNull();
  });

  it('o corpo do POST e o do PUT têm os campos do ProximaAcaoRequest do front: descrição, responsável, prazo e status', () => {
    const campos = ['descricao', 'prazo', 'responsavel', 'status'];
    expect(
      parametros(create)
        .map(([, nome]) => camel(nome))
        .sort(),
    ).toEqual(campos);
    expect(
      parametros(update)
        .map(([, nome]) => camel(nome))
        .sort(),
    ).toEqual(campos);
    const exemplo: ProximaAcaoRequest = { descricao: 'x', responsavel: null, prazo: null, status: 'pendente' };
    expect(Object.keys(exemplo).sort()).toEqual(campos);
  });

  it('o request usa snake_case e a resposta PascalCase, nos mesmos três status do backend', () => {
    const banco = [...entidade.matchAll(/const\s+string\s+\w+\s*=\s*"(\w+)"/g)].map((m) => m[1]);
    expect(banco).toEqual(expect.arrayContaining(['pendente', 'em_andamento', 'concluida']));
    const resposta = [...validators.matchAll(/=>\s*"(Pendente|EmAndamento|Concluida)"/g)].map((m) => m[1]);
    expect(resposta.sort()).toEqual(['Concluida', 'EmAndamento', 'Pendente']);

    const requests = STATUS_OPCOES.map((o) => o.value);
    expect(requests).toEqual(['pendente', 'em_andamento', 'concluida']);
    const respostas: ProximaAcaoStatus[] = ['Pendente', 'EmAndamento', 'Concluida'];
    expect(respostas.map(statusParaRequest)).toEqual(requests);
    for (const r of requests) expect(banco).toContain(r);
  });

  it('o mapa resposta -> request cobre cada status e volta ao mesmo valor do filtro', () => {
    const pares: [ProximaAcaoStatus, ProximaAcaoStatusRequest][] = [
      ['Pendente', 'pendente'],
      ['EmAndamento', 'em_andamento'],
      ['Concluida', 'concluida'],
    ];
    for (const [resposta, request] of pares) expect(statusParaRequest(resposta)).toBe(request);
  });

  it('o front não manda o obraId no corpo (a obra vem da rota)', () => {
    expect(parametros(create).some(([, nome]) => /obra/i.test(nome))).toBe(false);
    expect(parametros(update).some(([, nome]) => /obra/i.test(nome))).toBe(false);
  });
});
