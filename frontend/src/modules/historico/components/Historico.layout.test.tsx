import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { DetalheNo } from '@/interfaces/auditoria';
import { DE_REMOVIDO, DO_SISTEMA, registro } from '@/test/auditoria';
import { DetalhesArvore } from './DetalhesArvore';
import { HistoricoTabela } from './HistoricoTabela';

// jsdom não calcula calc()/max(): confere o valor declarado da propriedade, não o layout.

const valor = (id: string, rotulo: string, texto: string): DetalheNo => ({
  tipo: 'valor',
  id,
  rotulo,
  texto,
  oculto: false,
});

const colunasDoPar = (rotulo: string) => {
  const par = screen.getByText(rotulo).parentElement!;
  return par.style.gridTemplateColumns;
};

describe('DetalhesArvore - coluna de rótulos por nível', () => {
  it('nível 0 usa 9rem fixa (desconto de 0px)', () => {
    render(<DetalhesArvore nos={[valor('a', 'Rótulo raiz', 'x')]} />);
    expect(colunasDoPar('Rótulo raiz')).toBe('max(4rem, calc(9rem - 0px)) minmax(0, 1fr)');
  });

  it('cada nível aninhado desconta 17px, de modo que o valor fica no mesmo x', () => {
    const nos: DetalheNo[] = [
      valor('a', 'Nivel zero', '1'),
      {
        tipo: 'grupo',
        id: 'g1',
        rotulo: 'Grupo 1',
        filhos: [
          valor('b', 'Nivel um', '2'),
          { tipo: 'grupo', id: 'g2', rotulo: 'Grupo 2', filhos: [valor('c', 'Nivel dois', '3')] },
        ],
      },
    ];
    render(<DetalhesArvore nos={nos} />);

    expect(colunasDoPar('Nivel zero')).toBe('max(4rem, calc(9rem - 0px)) minmax(0, 1fr)');
    expect(colunasDoPar('Nivel um')).toBe('max(4rem, calc(9rem - 17px)) minmax(0, 1fr)');
    expect(colunasDoPar('Nivel dois')).toBe('max(4rem, calc(9rem - 34px)) minmax(0, 1fr)');
  });

  it('lista de valores também segue o desconto do nível, e o piso é sempre 4rem', () => {
    let no: DetalheNo = {
      tipo: 'lista',
      id: 'l',
      rotulo: 'Lista funda',
      itens: [valor('i', 'item', 'v')],
    };
    for (let i = 0; i < 6; i += 1) no = { tipo: 'grupo', id: `g${i}`, rotulo: `Grupo ${i}`, filhos: [no] };
    render(<DetalhesArvore nos={[no]} />);

    const colunas = colunasDoPar('Lista funda');
    expect(colunas).toBe('max(4rem, calc(9rem - 102px)) minmax(0, 1fr)');
    expect(colunas).toMatch(/^max\(4rem, /);
  });
});

describe('DetalhesArvore - rótulo longo sem espaço quebra dentro da coluna', () => {
  const LONGO = 'chave'.padEnd(70, 'k');

  const rotulos = (container: HTMLElement) => Array.from(container.querySelectorAll('dt'));

  it('todo <dt> (valor, lista de valores e grupo; nível 0 e aninhado) tem min-w-0 e break-words', () => {
    const nos: DetalheNo[] = [
      valor('a', LONGO, 'x'),
      { tipo: 'lista', id: 'l', rotulo: `lista${LONGO}`, itens: [valor('i', 'item', 'v')] },
      {
        tipo: 'grupo',
        id: 'g',
        rotulo: `grupo${LONGO}`,
        filhos: [
          valor('b', `aninhado${LONGO}`, 'y'),
          { tipo: 'lista', id: 'l2', rotulo: `listafunda${LONGO}`, itens: [valor('i2', 'item', 'w')] },
          { tipo: 'grupo', id: 'g2', rotulo: `grupofundo${LONGO}`, filhos: [valor('c', `fundo${LONGO}`, 'z')] },
        ],
      },
    ];
    const { container } = render(<DetalhesArvore nos={nos} />);

    const dts = rotulos(container);
    expect(dts).toHaveLength(7);
    for (const dt of dts) {
      expect(dt).toHaveClass('min-w-0');
      expect(dt).toHaveClass('break-words');
    }
  });

  it('o rótulo longo é renderizado inteiro, sem truncar o texto', () => {
    render(<DetalhesArvore nos={[valor('a', LONGO, 'x')]} />);
    expect(screen.getByText(LONGO)).toBeInTheDocument();
  });
});

describe('HistoricoTabela - altura de linha', () => {
  it('linhas de Sistema e Usuário removido têm a mesma classe de altura das demais', () => {
    render(<HistoricoTabela registros={[registro({}), DO_SISTEMA, DE_REMOVIDO]} onDetalhes={() => {}} />);

    const corpo = screen.getAllByRole('rowgroup')[1]!;
    const linhas = within(corpo).getAllByRole('row');
    expect(linhas).toHaveLength(3);
    for (const linha of linhas) expect(linha).toHaveClass('h-[57px]');
  });
});
