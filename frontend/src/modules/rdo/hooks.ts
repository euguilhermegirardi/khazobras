import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RdoFiltros, RdoRequest } from '@/interfaces/rdo';
import { createRdo, deleteRdo, getRdo, listRdo, updateRdo } from './api';
import { RDO_PAGE_SIZE } from './constants';

/** Prefixo de tudo do RDO da obra: invalidar por ele relê a lista (qualquer filtro/página) e os detalhes abertos. */
export const rdoKey = (obraId: string) => ['obra', obraId, 'rdo'] as const;

/**
 * Uma página da lista com o período no servidor. Mantém a página anterior na tela enquanto a próxima carrega.
 * `enabled` fica falso com o período inválido: a tela mostra o erro do campo e nada é pedido.
 */
export const useRdoLista = (obraId: string, filtros: RdoFiltros, pageIndex: number, enabled: boolean) =>
  useQuery({
    queryKey: [...rdoKey(obraId), 'lista', filtros, pageIndex, RDO_PAGE_SIZE],
    queryFn: ({ signal }) => listRdo(obraId, filtros, pageIndex, RDO_PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
    enabled,
  });

/**
 * Detalhe de um RDO (ver e editar). `gcTime: 0`: ao fechar o diálogo o cache some, então reabrir nunca preenche o
 * formulário com uma versão antiga.
 */
export const useRdoDetalhe = (obraId: string, id: string, enabled = true) =>
  useQuery({
    queryKey: [...rdoKey(obraId), 'detalhe', id],
    queryFn: ({ signal }) => getRdo(obraId, id, signal),
    gcTime: 0,
    enabled,
  });

export const useCriarRdo = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RdoRequest) => createRdo(obraId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rdoKey(obraId) }),
  });
};

/** Mesmo se falhar (404: removido por outra pessoa; 409) a lista precisa refletir o servidor. */
export const useAtualizarRdo = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: RdoRequest }) => updateRdo(obraId, id, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: rdoKey(obraId) }),
  });
};

export const useRemoverRdo = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteRdo(obraId, id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: rdoKey(obraId) }),
  });
};
