import { describe, expect, it } from 'vitest';
import { errosDeSenha, toUsuarioBody, usuarioFormSchema } from './usuarioForm';

describe('errosDeSenha (espelha o validator do backend)', () => {
  it('aceita senha com 8+ caracteres, maiúscula, minúscula e número', () => {
    expect(errosDeSenha('Senha123')).toEqual([]);
  });

  it('aponta cada regra que falta', () => {
    expect(errosDeSenha('abc')).toHaveLength(3);
    expect(errosDeSenha('abcdefgh1')).toEqual(['A senha deve conter ao menos uma letra maiúscula.']);
    expect(errosDeSenha('ABCDEFGH1')).toEqual(['A senha deve conter ao menos uma letra minúscula.']);
    expect(errosDeSenha('Abcdefgh')).toEqual(['A senha deve conter ao menos um número.']);
  });

  it('aceita 256 caracteres e recusa 257 (mesmo teto do backend, antes do hasher)', () => {
    expect(errosDeSenha('Aa1' + 'x'.repeat(253))).toEqual([]);
    expect(errosDeSenha('Aa1' + 'x'.repeat(254))).toEqual(['A senha aceita no máximo 256 caracteres.']);
  });
});

describe('usuarioFormSchema', () => {
  const valido = { name: 'Maria Silva', email: 'maria@example.com', password: 'Senha123', role: 'admin' as const };

  it('aceita dados válidos', () => {
    expect(usuarioFormSchema.safeParse(valido).success).toBe(true);
  });

  it('recusa nome vazio, e-mail inválido e senha fraca, cada um no seu campo', () => {
    const resultado = usuarioFormSchema.safeParse({ ...valido, name: ' ', email: 'sem-arroba', password: 'fraca' });
    expect(resultado.success).toBe(false);
    const campos = resultado.error?.issues.map((i) => i.path[0]);
    expect(campos).toEqual(['name', 'email', 'password']);
  });
});

describe('toUsuarioBody', () => {
  it('apara nome e e-mail e mantém a senha como digitada', () => {
    expect(toUsuarioBody({ name: ' Maria ', email: ' m@x.com ', password: ' Senha123 ', role: 'client' })).toEqual({
      name: 'Maria',
      email: 'm@x.com',
      password: ' Senha123 ',
      role: 'client',
    });
  });
});
