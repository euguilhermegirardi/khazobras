import type { Usuario, UsuarioDetalhe, UsuarioNovoRequest } from '@/interfaces/usuario';
import { apiRequest } from '@/services/apiClient';

/** Tudo aqui é só Master. Array simples, sem paginação. */
export const listUsuarios = (signal?: AbortSignal): Promise<Usuario[]> => apiRequest<Usuario[]>('/users', { signal });

/** 201 com o usuário; 409 e-mail já usado (`{ message }`); 400 validação (`errors`). A senha só trafega aqui. */
export const createUsuario = (body: UsuarioNovoRequest): Promise<Usuario> =>
  apiRequest<Usuario>('/users', { method: 'POST', body: { ...body } });

/** Usuário + obras vinculadas; 404. */
export const getUsuario = (id: string, signal?: AbortSignal): Promise<UsuarioDetalhe> =>
  apiRequest<UsuarioDetalhe>(`/users/${id}`, { signal });

/** 204 (idempotente); 404; 409 ao desativar a si mesmo ou o último Master ativo. */
export const setUsuarioAtivo = (id: string, isActive: boolean): Promise<void> =>
  apiRequest<void>(`/users/${id}/ativo`, { method: 'PATCH', body: { isActive } });

/** 204 (idempotente); 404 usuário ou obra inexistente. */
export const vincularObra = (userId: string, obraId: string): Promise<void> =>
  apiRequest<void>(`/users/${userId}/obras/${obraId}`, { method: 'POST' });

/** 204; 404 se o vínculo não existe. */
export const desvincularObra = (userId: string, obraId: string): Promise<void> =>
  apiRequest<void>(`/users/${userId}/obras/${obraId}`, { method: 'DELETE' });
