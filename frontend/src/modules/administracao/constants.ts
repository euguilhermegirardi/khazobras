import type { EquipeStatus, EquipeStatusRequest } from '@/interfaces/administracao';

/** Limites do backend (validators de empresa e equipe). */
export const EMPRESA_NOME_MAX = 150;
export const EMPRESA_CNPJ_CPF_MAX = 20;
export const EMPRESA_ENGENHEIRO_MAX = 150;
export const EMPRESA_CREA_MAX = 30;
export const EMPRESA_TELEFONE_MAX = 30;
export const EMPRESA_EMAIL_MAX = 255;
export const EMPRESA_ENDERECO_MAX = 300;

export const EQUIPE_NOME_MAX = 150;
export const EQUIPE_FUNCAO_MAX = 100;
export const EQUIPE_CONTATO_MAX = 150;
export const EQUIPE_VALOR_DIARIA_MAX = 9999999999.99;

/** Situação na resposta (PascalCase) -> rótulo. */
export const EQUIPE_STATUS_LABEL: Record<EquipeStatus, string> = {
  Ativo: 'Ativo',
  Inativo: 'Inativo',
};

/** Situação -> cor do Badge (mapa de status do design). */
export const EQUIPE_STATUS_BADGE: Record<EquipeStatus, 'success' | 'neutral'> = {
  Ativo: 'success',
  Inativo: 'neutral',
};

/** Resposta (PascalCase) -> request (snake_case). Um mapa por sentido, sem conversão de string. */
export const EQUIPE_STATUS_PARA_REQUEST: Record<EquipeStatus, EquipeStatusRequest> = {
  Ativo: 'ativo',
  Inativo: 'inativo',
};

export const EQUIPE_STATUS_OPCOES: { value: EquipeStatusRequest; label: string }[] = [
  { value: 'ativo', label: EQUIPE_STATUS_LABEL.Ativo },
  { value: 'inativo', label: EQUIPE_STATUS_LABEL.Inativo },
];

/** Texto fixo do 400 de senha atual errada (a API manda a mesma frase, mas sem depender dela para o campo). */
export const MENSAGEM_SENHA_ATUAL_INCORRETA = 'Senha atual incorreta.';
