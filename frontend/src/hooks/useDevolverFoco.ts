import { useState } from 'react';

/**
 * Devolve o foco ao botão que abriu um diálogo montado só enquanto aberto (`{estado && <Dialog open />}`).
 * Sem `DialogTrigger` o Radix não tem para onde devolver o foco e ele cai no `body`. Chamar no componente do
 * diálogo, que monta no clique: o elemento focado nesse momento é o que abriu. Passar o retorno a
 * `onCloseAutoFocus` do `DialogContent`.
 */
export const useDevolverFoco = () => {
  // Estados (o inicializador roda uma vez, na montagem)
  const [origem] = useState<HTMLElement | null>(() =>
    document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null,
  );

  // Functions
  const handleCloseAutoFocus = (event: Event) => {
    if (!origem?.isConnected) return;
    event.preventDefault();
    origem.focus();
  };

  return handleCloseAutoFocus;
};
