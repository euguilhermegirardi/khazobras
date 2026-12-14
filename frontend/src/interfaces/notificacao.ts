/**
 * Espelha NotificacaoResponse (GET /notificacoes/minhas devolve um array puro, sem paginação).
 * `modulos` são textos livres (o backend não tem lista fechada); `lidaAt === null` = não lida.
 */
export interface Notificacao {
  id: string;
  obraId: string;
  userId: string;
  modulos: string[];
  canal: string;
  enviadoAt: string;
  lidaAt: string | null;
}
