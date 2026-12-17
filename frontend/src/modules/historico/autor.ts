import type { RegistroAuditoria } from '@/interfaces/auditoria';

export interface AutorExibido {
  /** "Sistema" (sem autor), o nome do usuário ou "Usuário removido". */
  nome: string;
  email: string | null;
  /** Só o nome do usuário é "real"; "Sistema" e "Usuário removido" saem em tom secundário. */
  real: boolean;
}

/** Quem fez a ação: sem `userId` = Sistema; com `userId` mas sem nome = usuário removido. */
export const autorDe = (registro: RegistroAuditoria): AutorExibido => {
  if (registro.userId === null) return { nome: 'Sistema', email: null, real: false };
  if (!registro.usuarioNome) return { nome: 'Usuário removido', email: null, real: false };
  return { nome: registro.usuarioNome, email: registro.usuarioEmail, real: true };
};
