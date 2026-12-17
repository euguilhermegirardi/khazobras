import { describe, expect, it } from 'vitest';
import type { DetalheNo } from '@/interfaces/auditoria';
import { montarDetalhes } from './detalhes';

const valor = (no: DetalheNo | undefined) => {
  if (!no || no.tipo !== 'valor') throw new Error('esperava um nó de valor');
  return no;
};

const aninhar = (niveis: number): Record<string, unknown> => {
  let atual: Record<string, unknown> = { fim: 'folha' };
  for (let i = 1; i < niveis; i += 1) atual = { filho: atual };
  return atual;
};

const profundidade = (nos: DetalheNo[]): number =>
  nos.length === 0
    ? 0
    : 1 +
      Math.max(
        ...nos.map((no) => (no.tipo === 'valor' ? 0 : profundidade(no.tipo === 'grupo' ? no.filhos : no.itens))),
      );

describe('montarDetalhes', () => {
  it.each([null, undefined, {}, [], 'texto cru', 42, true])('raiz %j não gera nó', (entrada) => {
    expect(montarDetalhes(entrada)).toEqual([]);
  });

  it('chave conhecida ganha rótulo em português; desconhecida aparece como veio', () => {
    const nos = montarDetalhes({ obraId: 'x', chaveEstranha: 'y' });
    expect(nos.map((n) => n.rotulo)).toEqual(['Obra', 'chaveEstranha']);
  });

  it('"***" vira "Oculto" e o valor real nunca aparece', () => {
    const no = valor(montarDetalhes({ senhaInicial: '***' })[0]);
    expect(no.texto).toBe('Oculto');
    expect(no.oculto).toBe(true);
  });

  it('valor e valorContratado saem em R$; outro número, como número', () => {
    const nos = montarDetalhes({ valor: 2500.5, valorContratado: 150000.5, numero: 3, quantidade: 10 });
    const textos = nos.map((n) => valor(n).texto.replace(/\s/g, ' '));
    expect(textos).toEqual(['R$ 2.500,50', 'R$ 150.000,50', '3', '10']);
  });

  it('booleano, nulo e status conhecidos em português', () => {
    const nos = montarDetalhes({
      primeiraGravacao: true,
      lote: false,
      tipo: null,
      statusAnterior: 'pending_approval',
      statusNovo: 'approved',
      role: 'Client',
    });
    expect(nos.map((n) => valor(n).texto)).toEqual(['Sim', 'Não', '—', 'Aguardando aprovação', 'Aprovada', 'Cliente']);
  });

  it('valor texto com tags fica como texto (nada de HTML)', () => {
    const no = valor(montarDetalhes({ numero: '<script>alert(1)</script>' })[0]);
    expect(no.texto).toBe('<script>alert(1)</script>');
  });

  it('chave "constructor" e "__proto__" não herdam rótulo nem quebram', () => {
    const json = JSON.parse('{"constructor":"a","__proto__":"b","toString":"c"}') as unknown;
    const nos = montarDetalhes(json);
    expect(nos.map((n) => n.rotulo).sort()).toEqual(['__proto__', 'constructor', 'toString']);
    expect(nos.map((n) => valor(n).texto).sort()).toEqual(['a', 'b', 'c']);
  });

  it('valor "constructor" não herda tradução do protótipo', () => {
    expect(valor(montarDetalhes({ tipo: 'constructor' })[0]).texto).toBe('constructor');
  });

  it('objeto aninhado vira grupo; lista vira lista com "Item n"', () => {
    const [grupo, lista] = montarDetalhes({ a: { b: 'x' }, campos: ['valor', 'descricao'] });
    expect(grupo?.tipo).toBe('grupo');
    expect(lista?.tipo).toBe('lista');
    if (lista?.tipo === 'lista') expect(lista.itens.map((i) => i.rotulo)).toEqual(['Item 1', 'Item 2']);
  });

  it('raiz array vira itens', () => {
    const nos = montarDetalhes(['a', 'b']);
    expect(nos.map((n) => n.rotulo)).toEqual(['Item 1', 'Item 2']);
  });

  it('profundidade: 6 níveis aparecem e o 7º vira "Conteúdo omitido"', () => {
    const seis = montarDetalhes(aninhar(6));
    expect(profundidade(seis)).toBe(6);
    const sete = montarDetalhes(aninhar(8));
    expect(profundidade(sete)).toBeLessThanOrEqual(6);
    const textos = JSON.stringify(sete);
    expect(textos).toContain('Conteúdo omitido');
    expect(textos).not.toContain('folha');
  });

  it('no máximo 100 itens por objeto e por lista', () => {
    const objeto: Record<string, number> = {};
    for (let i = 0; i < 250; i += 1) objeto[`k${i}`] = i;
    expect(montarDetalhes(objeto)).toHaveLength(100);
    expect(montarDetalhes(Array.from({ length: 250 }, (_, i) => i))).toHaveLength(100);
    const [lista] = montarDetalhes({ campos: Array.from({ length: 250 }, (_, i) => `c${i}`) });
    if (lista?.tipo !== 'lista') throw new Error('esperava lista');
    expect(lista.itens).toHaveLength(100);
  });

  it('ids dos nós são únicos', () => {
    const nos = montarDetalhes({ a: { b: 1, c: [1, 2] }, d: 2 });
    const ids: string[] = [];
    const coletar = (lista: DetalheNo[]) =>
      lista.forEach((n) => {
        ids.push(n.id);
        if (n.tipo === 'grupo') coletar(n.filhos);
        if (n.tipo === 'lista') coletar(n.itens);
      });
    coletar(nos);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
