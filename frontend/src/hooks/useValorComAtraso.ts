import { useEffect, useState } from 'react';

/** Devolve `valor` só depois de `atrasoMs` sem mudar (busca por texto: uma requisição por pausa, não por tecla). */
export const useValorComAtraso = <T>(valor: T, atrasoMs: number): T => {
  // Estados
  const [atrasado, setAtrasado] = useState(valor);

  // Effects
  useEffect(() => {
    const timer = setTimeout(() => setAtrasado(valor), atrasoMs);
    return () => clearTimeout(timer);
  }, [valor, atrasoMs]);

  return atrasado;
};
