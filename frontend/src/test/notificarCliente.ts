import { http, HttpResponse } from 'msw';
import type { Destinatario } from '@/interfaces/notificarCliente';
import { API } from './server';

/** Dados e API simulada da tela Notificar cliente (admin por obra). Contrato real: backend/docs/API.md (Notificações). */
export const OBRA_ID = '22222222-2222-2222-2222-222222222222';
export const ROTA = `/admin/obras/${OBRA_ID}/notificar-cliente`;

export const CAMINHO_DESTINATARIOS = `${API}/obras/${OBRA_ID}/notificacoes/destinatarios`;
export const CAMINHO_ENVIO = `${API}/obras/${OBRA_ID}/notificacoes`;

export const destinatario = (n: number, nome = `Cliente ${n}`): Destinatario => ({
  id: `30000000-0000-0000-0000-${String(n).padStart(12, '0')}`,
  nome,
});

export const ANA = destinatario(1, 'Ana Souza');
export const BRUNO = destinatario(2, 'Bruno Lima');

/** Todos os rótulos e chaves dos 8 módulos, na ordem da sidebar do cliente (SPEC §5). */
export const MODULOS: { chave: string; label: string }[] = [
  { chave: 'dashboard', label: 'Dashboard' },
  { chave: 'cronograma', label: 'Cronograma' },
  { chave: 'fechamento', label: 'Fechamento' },
  { chave: 'financeiro', label: 'Financeiro' },
  { chave: 'contratos', label: 'Contratos' },
  { chave: 'relatorio-fotografico', label: 'Relatório fotográfico' },
  { chave: 'relatorio-mensal', label: 'Relatório mensal' },
  { chave: 'projetos', label: 'Projetos' },
];

/** GET destinatários (array simples) com contador de chamadas. */
export function destinatariosApi(lista: Destinatario[]) {
  const api = {
    chamadas: 0,
    handler: http.get(CAMINHO_DESTINATARIOS, () => {
      api.chamadas += 1;
      return HttpResponse.json(lista);
    }),
  };
  return api;
}

export const destinatariosComErro = (status = 500, body: Record<string, unknown> = {}) =>
  http.get(CAMINHO_DESTINATARIOS, () => HttpResponse.json(body, { status }));

/** POST envio: guarda o corpo cru de cada chamada e responde 201 `{ enviadas }`. */
export function envioApi(enviadas: number) {
  const api = {
    corpos: [] as unknown[],
    handler: http.post(CAMINHO_ENVIO, async ({ request }) => {
      api.corpos.push(await request.json());
      return HttpResponse.json({ enviadas }, { status: 201 });
    }),
  };
  return api;
}

/** POST envio que responde com erro (conta as chamadas). */
export function envioComErro(status: number, body: Record<string, unknown> = {}) {
  const api = {
    chamadas: 0,
    handler: http.post(CAMINHO_ENVIO, () => {
      api.chamadas += 1;
      return HttpResponse.json(body, { status });
    }),
  };
  return api;
}

/** POST envio com a resposta presa até `liberar()`: simula latência sem timers. */
export function envioPreso(enviadas: number) {
  let liberar: () => void = () => undefined;
  const porta = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  const api = {
    corpos: [] as unknown[],
    liberar: () => liberar(),
    handler: http.post(CAMINHO_ENVIO, async ({ request }) => {
      api.corpos.push(await request.json());
      await porta;
      return HttpResponse.json({ enviadas }, { status: 201 });
    }),
  };
  return api;
}
