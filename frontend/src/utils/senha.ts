export const SENHA_MIN = 8;
export const SENHA_MAX = 256;

/** Regra de senha do backend (SenhaRegras): teto, mínimo, maiúscula, minúscula e número. Lista vazia = senha válida. */
export function errosDeSenha(senha: string): string[] {
  const erros: string[] = [];
  if (senha.length > SENHA_MAX) erros.push(`A senha aceita no máximo ${SENHA_MAX} caracteres.`);
  if (senha.length < SENHA_MIN) erros.push(`A senha deve ter no mínimo ${SENHA_MIN} caracteres.`);
  if (!/[A-Z]/.test(senha)) erros.push('A senha deve conter ao menos uma letra maiúscula.');
  if (!/[a-z]/.test(senha)) erros.push('A senha deve conter ao menos uma letra minúscula.');
  if (!/[0-9]/.test(senha)) erros.push('A senha deve conter ao menos um número.');
  return erros;
}
