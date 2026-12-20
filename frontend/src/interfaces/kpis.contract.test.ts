import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { kpis, kpisVazio } from '@/test/kpis';

/** Contrato entre o front (interfaces + fixtures + mock de captura) e o backend (`KpisResponse` e filhos). */
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const response = readFileSync(resolve(RAIZ, 'backend/src/KhazObras.Application/Dtos/Kpis/KpisResponse.cs'), 'utf8');
const mock = JSON.parse(readFileSync(resolve(RAIZ, 'frontend/e2e/mocks/kpis.json'), 'utf8')) as Record<
  string,
  Record<string, unknown>
>;

/** Parâmetros de cada `record X(Tipo Nome, ...)`: { X: [["Guid","ObraId"], ...] }. */
const registros = (fonte: string): Record<string, [string, string][]> => {
  const saida: Record<string, [string, string][]> = {};
  for (const m of fonte.matchAll(/record\s+(\w+)\(([\s\S]*?)\)\s*;/g)) {
    saida[m[1] as string] = (m[2] as string)
      .split(',')
      .map((p) => p.trim().split(/\s+/))
      .filter((p) => p.length === 2)
      .map(([tipo, nome]) => [tipo as string, nome as string]);
  }
  return saida;
};
const camel = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const campos = (r: [string, string][] | undefined) => (r ?? []).map(([, nome]) => camel(nome)).sort();
const anulaveis = (r: [string, string][] | undefined) =>
  (r ?? [])
    .filter(([tipo]) => tipo.endsWith('?'))
    .map(([, nome]) => camel(nome))
    .sort();

const dto = registros(response);
const chaves = (o: object) => Object.keys(o).sort();

describe('KPIs - contrato com o backend (KpisResponse.cs)', () => {
  it('o backend declara os 4 records esperados', () => {
    expect(Object.keys(dto).sort()).toEqual([
      'KpisCustoResponse',
      'KpisMesResponse',
      'KpisPrazoResponse',
      'KpisResponse',
    ]);
  });

  it('a resposta raiz tem os mesmos campos do KpisResponse', () => {
    expect(chaves(kpis())).toEqual(campos(dto.KpisResponse));
  });

  it('prazo, custo e cada ponto da série têm os mesmos campos dos records do backend', () => {
    const r = kpis();
    expect(chaves(r.prazo)).toEqual(campos(dto.KpisPrazoResponse));
    expect(chaves(r.custo)).toEqual(campos(dto.KpisCustoResponse));
    for (const ponto of r.serieMensal) expect(chaves(ponto)).toEqual(campos(dto.KpisMesResponse));
  });

  it('o mock de captura/e2e tem os mesmos campos do backend (raiz, prazo, custo e série)', () => {
    const r = mock['GET /obras/*/kpis'] as unknown as ReturnType<typeof kpis>;
    expect(chaves(r)).toEqual(campos(dto.KpisResponse));
    expect(chaves(r.prazo)).toEqual(campos(dto.KpisPrazoResponse));
    expect(chaves(r.custo)).toEqual(campos(dto.KpisCustoResponse));
    for (const ponto of r.serieMensal) expect(chaves(ponto)).toEqual(campos(dto.KpisMesResponse));
  });

  it('campos anuláveis do backend: SPI, CPI, datas de prazo e dias de desvio (prazo/custo); avanços, SPI, EV e CPI (série); rótulo (raiz)', () => {
    expect(anulaveis(dto.KpisResponse)).toEqual(['rotuloFormulas']);
    expect(anulaveis(dto.KpisPrazoResponse)).toEqual([
      'desvioPrazoDias',
      'fimPrevisto',
      'fimProjetado',
      'inicioPrevisto',
      'spi',
    ]);
    expect(anulaveis(dto.KpisCustoResponse)).toEqual(['cpi']);
    expect(anulaveis(dto.KpisMesResponse)).toEqual(['avancoPlanejado', 'avancoReal', 'cpi', 'spi', 'valorAgregado']);
  });

  it('a fixture da obra sem etapas usa null (nunca zero) exatamente nos campos anuláveis sem base', () => {
    const v = kpisVazio();
    expect(v.prazo.spi).toBeNull();
    expect(v.prazo.desvioPrazoDias).toBeNull();
    expect(v.prazo.fimProjetado).toBeNull();
    expect(v.prazo.inicioPrevisto).toBeNull();
    expect(v.prazo.fimPrevisto).toBeNull();
    expect(v.custo.cpi).toBeNull();
    expect(v.serieMensal).toEqual([]);
  });

  it('datas são DateOnly (yyyy-MM-dd) e os decimais são number', () => {
    expect(response).toMatch(/DateOnly Hoje/);
    expect(response).toMatch(/DateOnly Mes/);
    const r = kpis();
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    expect(r.hoje).toMatch(iso);
    for (const d of [r.prazo.inicioPrevisto, r.prazo.fimPrevisto, r.prazo.fimProjetado]) expect(d).toMatch(iso);
    for (const p of r.serieMensal) expect(p.mes).toMatch(iso);
    expect(typeof r.custo.valorContratado).toBe('number');
  });
});
