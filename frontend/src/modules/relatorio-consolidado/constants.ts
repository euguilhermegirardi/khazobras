/** Nome usado se a resposta vier sem `Content-Disposition`. */
export const NOME_ARQUIVO_PADRAO = 'relatorio-consolidado.pdf';

export const ROTULO_BOTAO = 'Gerar relatório consolidado (PDF)';
export const TITULO_DIALOGO = 'Relatório consolidado';

/** O que entra e o que fica de fora do PDF (o backend nunca coloca custo real nem margem nele). */
export const TEXTO_CONFIRMACAO =
  'Gera um PDF com o resumo da obra, etapas, medições, relatórios mensais, fotos, projetos e o diário de obra. ' +
  'Não inclui custos reais nem margem. Pode levar até um minuto.';

export const TEXTO_GERANDO = 'Gerando o PDF... isso pode levar até um minuto';
export const TEXTO_SUCESSO = 'PDF gerado e baixado.';

export const MENSAGEM_OCUPADO = 'Há outros relatórios sendo gerados agora. Tente de novo em alguns segundos.';
export const MENSAGEM_DEMOROU = 'A geração demorou mais que o esperado. Tente de novo; se repetir, avise o suporte.';
export const MENSAGEM_SEM_PERMISSAO = 'Você não tem permissão para gerar o relatório desta obra.';
export const MENSAGEM_OBRA_NAO_ENCONTRADA = 'Obra não encontrada.';
export const MENSAGEM_FALHA = 'Não foi possível gerar o PDF.';
