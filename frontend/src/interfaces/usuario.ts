import type { Role } from './auth';

/** Espelha UserResponse (GET /users, POST /users). `createdAt` é um instante ISO 8601. Nunca traz senha nem hash. */
export interface Usuario {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

/** Obra vinculada a um usuário (só id e nome, sem valores). */
export interface UsuarioObra {
  id: string;
  nome: string;
}

/** Espelha o detalhe de GET /users/{id}. */
export interface UsuarioDetalhe extends Usuario {
  obras: UsuarioObra[];
}

/** Perfil no request (snake_case/minúsculo, como o validator do backend aceita). */
export type UsuarioRoleRequest = 'master' | 'admin' | 'client';

/** Corpo de POST /users (CreateUserRequest). */
export interface UsuarioNovoRequest {
  name: string;
  email: string;
  password: string;
  role: UsuarioRoleRequest;
}
