import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UsuarioNovoRequest } from '@/interfaces/usuario';
import { createUsuario, desvincularObra, getUsuario, listUsuarios, setUsuarioAtivo, vincularObra } from './api';

export const usuariosKey = ['usuarios'] as const;
export const usuarioKey = (id: string) => ['usuarios', id] as const;

export const useUsuarios = () => useQuery({ queryKey: usuariosKey, queryFn: ({ signal }) => listUsuarios(signal) });

export const useUsuario = (id: string) =>
  useQuery({ queryKey: usuarioKey(id), queryFn: ({ signal }) => getUsuario(id, signal) });

export const useCriarUsuario = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UsuarioNovoRequest) => createUsuario(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usuariosKey }),
  });
};

/** Mesmo se falhar (409, 404) a lista precisa refletir o servidor. */
export const useAlterarAtivo = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => setUsuarioAtivo(id, isActive),
    onSettled: () => queryClient.invalidateQueries({ queryKey: usuariosKey }),
  });
};

export const useVincularObra = (userId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (obraId: string) => vincularObra(userId, obraId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: usuarioKey(userId) }),
  });
};

export const useDesvincularObra = (userId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (obraId: string) => desvincularObra(userId, obraId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: usuarioKey(userId) }),
  });
};
