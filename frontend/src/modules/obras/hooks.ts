import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { ObraRequest, ObraUpdateRequest } from '@/interfaces/obra';
import { createObra, listObras, updateObra } from './api';

export const useObras = (pageIndex: number, pageSize: number) =>
  useQuery({
    queryKey: ['obras', pageIndex, pageSize] as const,
    queryFn: ({ signal }) => listObras(pageIndex, pageSize, signal),
    // Trocar de página mantém a lista anterior na tela até a nova chegar.
    placeholderData: keepPreviousData,
  });

/**
 * Tudo que mostra dados da obra: o hub e o seletor (`['obras', ...]`), o comparativo (`['dashboard', ...]`) e todas as
 * telas da obra (`['obra', obraId, ...]`: detalhe, dashboards, KPIs, rentabilidade, curva S...). Valor contratado e
 * status entram nas contas de várias delas.
 */
const invalidarObras = (queryClient: QueryClient, obraId?: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: ['obras'] }),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    obraId ? queryClient.invalidateQueries({ queryKey: ['obra', obraId] }) : Promise.resolve(),
  ]);

export const useCriarObra = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ObraRequest) => createObra(body),
    onSuccess: () => invalidarObras(queryClient),
  });
};

/** Mesmo se falhar (404: obra removida) as listas precisam refletir o servidor. */
export const useAtualizarObra = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ObraUpdateRequest }) => updateObra(id, body),
    onSettled: (_data, _error, { id }) => invalidarObras(queryClient, id),
  });
};
