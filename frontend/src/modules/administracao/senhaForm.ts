import { z } from 'zod';
import type { TrocarSenhaRequest } from '@/interfaces/administracao';
import { errosDeSenha, SENHA_MAX } from '@/utils/senha';

/** Espelha o validator de POST /users/me/senha; `confirmacao` existe só no front e nunca é enviada. */
export interface SenhaFormValues {
  senhaAtual: string;
  novaSenha: string;
  confirmacao: string;
}

export type SenhaCampo = keyof SenhaFormValues;

export const SENHA_FORM_VAZIO: SenhaFormValues = { senhaAtual: '', novaSenha: '', confirmacao: '' };

/** Chave do servidor (minúscula) -> campo. `confirmacao` não existe no servidor. */
export const SENHA_CAMPOS_SERVIDOR: Record<string, Exclude<SenhaCampo, 'confirmacao'>> = {
  senhaatual: 'senhaAtual',
  novasenha: 'novaSenha',
};

export const senhaFormSchema = z
  .object({ senhaAtual: z.string(), novaSenha: z.string(), confirmacao: z.string() })
  .superRefine((v, ctx) => {
    const erro = (campo: SenhaCampo, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });

    if (v.senhaAtual === '') erro('senhaAtual', 'Informe a senha atual.');
    else if (v.senhaAtual.length > SENHA_MAX) erro('senhaAtual', `A senha aceita no máximo ${SENHA_MAX} caracteres.`);

    if (v.novaSenha === '') erro('novaSenha', 'Informe a nova senha.');
    else if (v.novaSenha.length > SENHA_MAX) erro('novaSenha', `A senha aceita no máximo ${SENHA_MAX} caracteres.`);
    else {
      const regras = errosDeSenha(v.novaSenha);
      if (regras.length > 0) erro('novaSenha', regras.join(' '));
      else if (v.novaSenha === v.senhaAtual) erro('novaSenha', 'A nova senha deve ser diferente da atual.');
    }

    if (v.confirmacao === '') erro('confirmacao', 'Repita a nova senha.');
    else if (v.confirmacao !== v.novaSenha) erro('confirmacao', 'A confirmação não é igual à nova senha.');
  });

/** Corpo do POST: sem a confirmação, senhas exatamente como digitadas (sem trim). */
export function toTrocarSenhaBody(v: SenhaFormValues): TrocarSenhaRequest {
  return { senhaAtual: v.senhaAtual, novaSenha: v.novaSenha };
}
