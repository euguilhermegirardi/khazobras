import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EmpresaRequest, EquipeRequest, TrocarSenhaRequest } from '@/interfaces/administracao';
import {
  changeOwnPassword,
  createEquipeMembro,
  deleteEquipeMembro,
  getEmpresa,
  listEquipe,
  saveEmpresa,
  updateEquipeMembro,
} from './api';

export const empresaKey = ['empresa'] as const;
export const equipeKey = ['equipe'] as const;

export const useEmpresa = () => useQuery({ queryKey: empresaKey, queryFn: ({ signal }) => getEmpresa(signal) });

export const useEquipe = () => useQuery({ queryKey: equipeKey, queryFn: ({ signal }) => listEquipe(signal) });

export const useSalvarEmpresa = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: EmpresaRequest) => saveEmpresa(body),
    onSuccess: (empresa) => queryClient.setQueryData(empresaKey, empresa),
  });
};

export const useCriarEquipeMembro = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: EquipeRequest) => createEquipeMembro(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: equipeKey }),
  });
};

/** Mesmo se falhar (404: removido por outra pessoa) a lista precisa refletir o servidor. */
export const useAtualizarEquipeMembro = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: EquipeRequest }) => updateEquipeMembro(id, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: equipeKey }),
  });
};

export const useRemoverEquipeMembro = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteEquipeMembro(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: equipeKey }),
  });
};

/**
 * `gcTime: 0`: o cache de mutações guarda `variables` (as senhas) até o coletor passar; sem isso elas ficariam na
 * memória por minutos depois de usadas.
 */
export const useTrocarSenha = () =>
  useMutation({ mutationFn: (body: TrocarSenhaRequest) => changeOwnPassword(body), gcTime: 0 });
