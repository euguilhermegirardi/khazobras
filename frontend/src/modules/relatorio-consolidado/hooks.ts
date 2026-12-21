import { useMutation } from '@tanstack/react-query';
import { saveBlob } from '@/utils/download';
import { baixarRelatorioConsolidado } from './api';
import { NOME_ARQUIVO_PADRAO } from './constants';

/**
 * Gera o PDF e o salva pela API autenticada (Bearer -> blob -> link temporário, object URL revogado depois do clique).
 * A variável é o `AbortSignal` da geração: quem chama cancela a requisição por ele. O resultado é o nome do arquivo.
 */
export const useGerarRelatorioConsolidado = (obraId: string) =>
  useMutation({
    mutationFn: async (signal: AbortSignal) => {
      const { blob, fileName } = await baixarRelatorioConsolidado(obraId, signal);
      const nome = fileName ?? NOME_ARQUIVO_PADRAO;
      saveBlob(blob, nome);
      return nome;
    },
  });
