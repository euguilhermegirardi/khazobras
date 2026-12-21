import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import {
  MENSAGEM_DEMOROU,
  MENSAGEM_FALHA,
  MENSAGEM_OBRA_NAO_ENCONTRADA,
  MENSAGEM_OCUPADO,
  MENSAGEM_SEM_PERMISSAO,
} from './constants';

export interface ErroGeracao {
  erro: MensagemErro;
  /** 429, 504, 5xx e rede mudam se tentar de novo; 403 e 404 não. */
  repetivel: boolean;
}

/** Traduz a falha da geração em texto simples. O 401 já encerrou a sessão no `apiClient` (a tela volta ao login). */
export function traduzirErroGeracao(error: unknown): ErroGeracao {
  if (error instanceof ApiError) {
    if (error.status === 429) return { erro: { message: MENSAGEM_OCUPADO }, repetivel: true };
    if (error.status === 504) return { erro: { message: MENSAGEM_DEMOROU }, repetivel: true };
    if (error.kind === 'forbidden') return { erro: { message: MENSAGEM_SEM_PERMISSAO }, repetivel: false };
    if (error.kind === 'not_found') return { erro: { message: MENSAGEM_OBRA_NAO_ENCONTRADA }, repetivel: false };
    if (error.kind === 'unauthorized') return { erro: { message: error.message }, repetivel: false };
  }
  return { erro: toMensagemErro(error, MENSAGEM_FALHA), repetivel: true };
}
