import type { Role } from '@/interfaces/auth';

export const ADMIN_ROLES: readonly Role[] = ['Master', 'Admin'];
/** Telas só do Master (Gestão de usuários, Administração). */
export const MASTER_ROLES: readonly Role[] = ['Master'];
export const CLIENT_ROLES: readonly Role[] = ['Client'];
