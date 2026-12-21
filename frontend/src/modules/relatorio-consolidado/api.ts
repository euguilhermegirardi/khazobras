import { apiDownload } from '@/services/apiClient';

/**
 * Admin/Master. Sem query nem corpo. Devolve o PDF (pode levar dezenas de segundos e pesar alguns MB) e o nome do
 * `Content-Disposition`. 429 = já há 2 PDFs sendo gerados; 504 = passou de 60 s; Client recebe 403.
 */
export const baixarRelatorioConsolidado = (obraId: string, signal?: AbortSignal) =>
  apiDownload(`/obras/${encodeURIComponent(obraId)}/relatorio-consolidado`, signal);
