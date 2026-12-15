import type { Destinatario, NotificarClienteResponse } from '@/interfaces/notificarCliente';
import { apiRequest } from '@/services/apiClient';

/** Admin/Master. Array simples; 404 obra; 403. */
export const listDestinatarios = (obraId: string, signal?: AbortSignal): Promise<Destinatario[]> =>
  apiRequest<Destinatario[]>(`/obras/${encodeURIComponent(obraId)}/notificacoes/destinatarios`, { signal });

/** 201 `{ enviadas }`; 400 corpo inválido; 404 obra; 403; 409 `{ message }` sem cliente ativo vinculado (nada criado). */
export const notificarCliente = (obraId: string, modulos: string[]): Promise<NotificarClienteResponse> =>
  apiRequest<NotificarClienteResponse>(`/obras/${encodeURIComponent(obraId)}/notificacoes`, {
    method: 'POST',
    body: { modulos },
  });
