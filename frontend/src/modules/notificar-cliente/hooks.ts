import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listDestinatarios, notificarCliente } from './api';

export const destinatariosKey = (obraId: string) => ['obra', obraId, 'notificar', 'destinatarios'] as const;

export const useDestinatarios = (obraId: string) =>
  useQuery({ queryKey: destinatariosKey(obraId), queryFn: ({ signal }) => listDestinatarios(obraId, signal) });

/** Só a lista de destinatários é revalidada (um 409 indica que ela mudou); nada do sino do cliente é tocado aqui. */
export const useNotificarCliente = (obraId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (modulos: string[]) => notificarCliente(obraId, modulos),
    onSettled: () => queryClient.invalidateQueries({ queryKey: destinatariosKey(obraId) }),
  });
};
