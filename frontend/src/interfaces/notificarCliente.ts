/** Espelha o DTO de GET /obras/{obraId}/notificacoes/destinatarios (cliente ativo vinculado; sem e-mail). */
export interface Destinatario {
  id: string;
  nome: string;
}

/** Corpo de POST /obras/{obraId}/notificacoes: chaves minúsculas dos módulos (o front só envia `fechamento`). */
export interface NotificarClienteRequest {
  modulos: string[];
}

/** 201: quantas notificações foram criadas (uma por cliente ativo vinculado). */
export interface NotificarClienteResponse {
  enviadas: number;
}
