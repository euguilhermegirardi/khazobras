import { describe, expect, it } from 'vitest';
import { descreverNotificacao, juntarRotulos, labelDoModulo } from './modulos';

describe('modulos', () => {
  it('traduz as chaves conhecidas e trata medicoes como Fechamento', () => {
    expect(labelDoModulo('relatorio-fotografico')).toBe('Relatório fotográfico');
    expect(labelDoModulo('medicoes')).toBe('Fechamento');
  });

  it('deixa legível um módulo desconhecido', () => {
    expect(labelDoModulo('relatorio_extra')).toBe('Relatorio extra');
    expect(labelDoModulo('')).toBe('Obra');
  });

  it('junta rótulos em português', () => {
    expect(juntarRotulos(['A'])).toBe('A');
    expect(juntarRotulos(['A', 'B'])).toBe('A e B');
    expect(juntarRotulos(['A', 'B', 'C'])).toBe('A, B e C');
  });

  it('descreve a notificação sem repetir rótulos', () => {
    expect(descreverNotificacao(['medicoes', 'fechamento', 'financeiro'])).toBe('Atualizamos: Fechamento e Financeiro');
    expect(descreverNotificacao([])).toBe('Atualizamos a sua obra');
  });
});
