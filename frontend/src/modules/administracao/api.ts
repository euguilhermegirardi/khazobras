import type {
  Empresa,
  EmpresaRequest,
  EquipeMembro,
  EquipeRequest,
  TrocarSenhaRequest,
} from '@/interfaces/administracao';
import { apiRequest } from '@/services/apiClient';

/** Admin/Master. 200 sempre; empresa ainda não cadastrada vem com `nome: ""` e `updatedAt: null`. */
export const getEmpresa = (signal?: AbortSignal): Promise<Empresa> => apiRequest<Empresa>('/empresa', { signal });

/** Upsert da linha única. 200 com o registro salvo; 400 `errors` por campo (PascalCase). */
export const saveEmpresa = (body: EmpresaRequest): Promise<Empresa> =>
  apiRequest<Empresa>('/empresa', { method: 'PUT', body: { ...body } });

/** Array simples ordenado por nome, sem paginação. */
export const listEquipe = (signal?: AbortSignal): Promise<EquipeMembro[]> =>
  apiRequest<EquipeMembro[]>('/equipe', { signal });

/** 201 com o colaborador; 400 por campo. */
export const createEquipeMembro = (body: EquipeRequest): Promise<EquipeMembro> =>
  apiRequest<EquipeMembro>('/equipe', { method: 'POST', body: { ...body } });

/** 200; 404 (colaborador removido); 400 por campo. */
export const updateEquipeMembro = (id: string, body: EquipeRequest): Promise<EquipeMembro> =>
  apiRequest<EquipeMembro>(`/equipe/${id}`, { method: 'PUT', body: { ...body } });

/** 204, exclusão definitiva; 404 se já não existe. */
export const deleteEquipeMembro = (id: string): Promise<void> =>
  apiRequest<void>(`/equipe/${id}`, { method: 'DELETE' });

/**
 * Qualquer autenticado, só a própria senha. 204; 400 `{ message: "Senha atual incorreta." }` (nunca 401, que
 * deslogaria) ou `errors.NovaSenha`; 403 conta inativa. As senhas só trafegam neste corpo.
 */
export const changeOwnPassword = (body: TrocarSenhaRequest): Promise<void> =>
  apiRequest<void>('/users/me/senha', { method: 'POST', body: { ...body } });
