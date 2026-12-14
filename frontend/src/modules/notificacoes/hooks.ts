import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listMinhasNotificacoes, marcarNotificacaoLida } from './api';

const NOTIFICACOES_KEY = ['notificacoes', 'minhas'] as const;

/** Busca ao montar e ao focar a janela (padrão do TanStack Query); sem polling (SPEC §10: sem websockets). */
export const useMinhasNotificacoes = () =>
  useQuery({
    queryKey: NOTIFICACOES_KEY,
    queryFn: ({ signal }) => listMinhasNotificacoes(signal),
  });

export const useMarcarNotificacaoLida = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => marcarNotificacaoLida(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTIFICACOES_KEY }),
  });
};
