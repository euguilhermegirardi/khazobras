import { z } from 'zod';
import type { UsuarioNovoRequest, UsuarioRoleRequest } from '@/interfaces/usuario';
import { EMAIL_MAX, NOME_MAX, SENHA_MIN } from './constants';

/** Espelha CreateUserRequestValidator do backend (nome, e-mail, senha forte, perfil). */
export interface UsuarioFormValues {
  name: string;
  email: string;
  password: string;
  role: UsuarioRoleRequest;
}

export type UsuarioCampo = keyof UsuarioFormValues;

export const USUARIO_FORM_VAZIO: UsuarioFormValues = { name: '', email: '', password: '', role: 'client' };

/** Chave do servidor (minúscula) -> campo. O resto cai nos erros gerais. */
export const USUARIO_CAMPOS_SERVIDOR: Record<string, UsuarioCampo> = {
  name: 'name',
  email: 'email',
  password: 'password', // trellis:allow-secret (nome de campo, não valor)
  role: 'role',
};

// Mesmo critério do EmailAddress() do FluentValidation, na prática: algo@dominio sem espaços.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+$/;

/** Mensagens da senha, na ordem do validator. Lista vazia = senha válida. */
export function errosDeSenha(senha: string): string[] {
  const erros: string[] = [];
  if (senha.length < SENHA_MIN) erros.push(`A senha deve ter no mínimo ${SENHA_MIN} caracteres.`);
  if (!/[A-Z]/.test(senha)) erros.push('A senha deve conter ao menos uma letra maiúscula.');
  if (!/[a-z]/.test(senha)) erros.push('A senha deve conter ao menos uma letra minúscula.');
  if (!/[0-9]/.test(senha)) erros.push('A senha deve conter ao menos um número.');
  return erros;
}

export const usuarioFormSchema = z
  .object({
    name: z.string(),
    email: z.string(),
    password: z.string(),
    role: z.enum(['master', 'admin', 'client']),
  })
  .superRefine((v, ctx) => {
    const erro = (campo: UsuarioCampo, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });

    const nome = v.name.trim();
    if (nome === '') erro('name', 'Informe o nome.');
    else if (nome.length > NOME_MAX) erro('name', `O nome aceita no máximo ${NOME_MAX} caracteres.`);

    const email = v.email.trim();
    if (email === '') erro('email', 'Informe o e-mail.');
    else if (!EMAIL_REGEX.test(email)) erro('email', 'E-mail inválido.');
    else if (email.length > EMAIL_MAX) erro('email', `O e-mail aceita no máximo ${EMAIL_MAX} caracteres.`);

    if (v.password === '') erro('password', 'Informe a senha.');
    else {
      const senha = errosDeSenha(v.password);
      if (senha.length > 0) erro('password', senha.join(' '));
    }
  });

/** Corpo do POST: nome e e-mail aparados; a senha segue exatamente como digitada. */
export function toUsuarioBody(v: UsuarioFormValues): UsuarioNovoRequest {
  return { name: v.name.trim(), email: v.email.trim(), password: v.password, role: v.role };
}
