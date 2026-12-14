import type { Role } from '@/interfaces/auth';
import type { UsuarioRoleRequest } from '@/interfaces/usuario';

/** Perfil na resposta (PascalCase) -> rótulo em português. */
export const ROLE_LABEL: Record<Role, string> = {
  Master: 'Master',
  Admin: 'Administrador',
  Client: 'Cliente',
};

/** Perfil na resposta -> cor do Badge (mapa de status do design). */
export const ROLE_BADGE: Record<Role, 'info' | 'success' | 'neutral'> = {
  Master: 'info',
  Admin: 'success',
  Client: 'neutral',
};

/** Opções do formulário de criação (valor do request em minúsculas). */
export const ROLE_OPCOES: { value: UsuarioRoleRequest; label: string }[] = [
  { value: 'client', label: ROLE_LABEL.Client },
  { value: 'admin', label: ROLE_LABEL.Admin },
  { value: 'master', label: ROLE_LABEL.Master },
];

export const SENHA_MIN = 8;
export const NOME_MAX = 150;
export const EMAIL_MAX = 255;

/** Texto fixo do 409 de desativação quando o servidor não manda mensagem utilizável. */
export const MENSAGEM_CONFLITO_ATIVO =
  'Não foi possível desativar este usuário. Você não pode desativar a si mesmo e precisa haver ao menos um Master ativo.';
