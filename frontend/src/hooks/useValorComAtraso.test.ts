import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useValorComAtraso } from './useValorComAtraso';

describe('useValorComAtraso', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('começa com o valor inicial, sem esperar', () => {
    const { result } = renderHook(() => useValorComAtraso('abc', 300));

    expect(result.current).toBe('abc');
  });

  it('só devolve o novo valor depois do atraso', () => {
    const { result, rerender } = renderHook(({ valor }) => useValorComAtraso(valor, 300), {
      initialProps: { valor: '' },
    });

    rerender({ valor: 'cim' });
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current).toBe('');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('cim');
  });

  it('mudanças em sequência reiniciam a espera: só o último valor passa', () => {
    const { result, rerender } = renderHook(({ valor }) => useValorComAtraso(valor, 300), {
      initialProps: { valor: '' },
    });

    rerender({ valor: 'c' });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    rerender({ valor: 'ci' });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current).toBe('');

    rerender({ valor: 'cim' });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current).toBe('cim');
  });

  it('voltar ao valor anterior dentro do atraso não dispara mudança', () => {
    const { result, rerender } = renderHook(({ valor }) => useValorComAtraso(valor, 300), {
      initialProps: { valor: 'a' },
    });

    rerender({ valor: 'b' });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    rerender({ valor: 'a' });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe('a');
  });
});
