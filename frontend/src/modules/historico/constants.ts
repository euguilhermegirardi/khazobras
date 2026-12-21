export const HISTORICO_PAGE_SIZE = 20;
export const BUSCA_DEBOUNCE_MS = 300;
/** Mesmo teto do backend para `busca`. */
export const HISTORICO_BUSCA_MAX = 150;
/** Valor do `select` que significa "sem filtro" (nunca vai para a query). */
export const FILTRO_TODAS = '';
/** Intervalo de anos aceito pelo backend em `de` e `ate`. */
export const ANO_MINIMO = 2000;
export const ANO_MAXIMO = 2100;
/** Profundidade máxima de `detalhes` exibida (o que passar disso vira "Conteúdo omitido"). */
export const DETALHES_PROFUNDIDADE_MAX = 6;
/** Itens exibidos por objeto ou lista de `detalhes` (protege o DOM de um registro gigante). */
export const DETALHES_ITENS_MAX = 100;

/** Valor mascarado pelo backend em chaves sensíveis. */
export const VALOR_OCULTO = '***';

/**
 * Ações que o backend grava (`RegistrarAsync`), em português. Consulte sempre com `rotuloAcao`: o código cru é o
 * fallback para o que não estiver aqui (ação nova do backend ou registro antigo).
 */
export const ACAO_LABEL: Readonly<Record<string, string>> = {
  empresa_atualizada: 'Dados da empresa atualizados',
  equipe_atualizada: 'Membro da equipe atualizado',
  equipe_criada: 'Membro da equipe criado',
  equipe_removida: 'Membro da equipe removido',
  estoque_item_atualizado: 'Item de estoque atualizado',
  estoque_item_criado: 'Item de estoque criado',
  estoque_item_removido: 'Item de estoque removido',
  estoque_movimentacao_registrada: 'Movimentação de estoque registrada',
  etapa_atualizada: 'Etapa atualizada',
  etapa_criada: 'Etapa criada',
  fornecedor_ativado: 'Fornecedor ativado',
  fornecedor_atualizado: 'Fornecedor atualizado',
  fornecedor_criado: 'Fornecedor criado',
  fornecedor_desativado: 'Fornecedor desativado',
  fornecedor_removido: 'Fornecedor removido',
  foto_editada: 'Foto editada',
  foto_removida: 'Foto removida',
  fotos_reordenadas: 'Fotos reordenadas',
  contrato_criado: 'Contrato criado',
  lancamento_anexo_removido: 'Anexo de lançamento removido',
  lancamento_criado: 'Lançamento criado',
  lancamento_editado: 'Lançamento editado',
  lancamento_excluido: 'Lançamento excluído',
  lancamento_visibilidade_alterada: 'Visibilidade de lançamento alterada',
  medicao_aprovada: 'Medição aprovada',
  medicao_criada: 'Medição criada',
  medicao_nf_emitida: 'Nota fiscal da medição emitida',
  notificacao_enviada: 'Notificação enviada',
  obra_criada: 'Obra criada',
  obra_atualizada: 'Obra atualizada',
  pagamento_registrado: 'Pagamento registrado',
  pipeline_atualizado: 'Oportunidade atualizada',
  pipeline_criado: 'Oportunidade criada',
  pipeline_removido: 'Oportunidade removida',
  prestador_atualizado: 'Prestador atualizado',
  prestador_criado: 'Prestador criado',
  prestador_removido: 'Prestador removido',
  proxima_acao_atualizada: 'Próxima ação atualizada',
  proxima_acao_criada: 'Próxima ação criada',
  proxima_acao_removida: 'Próxima ação removida',
  projeto_editado: 'Projeto editado',
  projeto_enviado: 'Projeto enviado',
  projeto_excluido: 'Projeto excluído',
  rdo_atualizado: 'RDO atualizado',
  rdo_criado: 'RDO criado',
  rdo_removido: 'RDO removido',
  relatorio_consolidado_gerado: 'Relatório consolidado gerado',
  relatorio_fotografico_criado: 'Relatório fotográfico criado',
  relatorio_fotografico_editado: 'Relatório fotográfico editado',
  relatorio_fotografico_excluido: 'Relatório fotográfico excluído',
  relatorio_mensal_criado: 'Relatório mensal criado',
  relatorio_mensal_editado: 'Relatório mensal editado',
  relatorio_mensal_excluido: 'Relatório mensal excluído',
  relatorio_mensal_publicado: 'Relatório mensal publicado',
  senha_alteracao_falhou: 'Tentativa de troca de senha recusada',
  senha_alterada: 'Senha alterada',
  usuario_criado: 'Usuário criado',
  usuario_desativado: 'Usuário desativado',
  usuario_desvinculado_obra: 'Usuário desvinculado de obra',
  usuario_reativado: 'Usuário reativado',
  usuario_vinculado_obra: 'Usuário vinculado a obra',
};

/** Entidades que o backend grava, em português (mesmo fallback no código cru). */
export const ENTIDADE_LABEL: Readonly<Record<string, string>> = {
  contrato: 'Contrato',
  empresa: 'Empresa',
  equipe_membro: 'Equipe',
  estoque_item: 'Item de estoque',
  estoque_movimentacao: 'Movimentação de estoque',
  etapa: 'Etapa',
  financeiro_lancamento: 'Lançamento financeiro',
  fornecedor: 'Fornecedor',
  medicao: 'Medição',
  obra: 'Obra',
  pagamento: 'Pagamento',
  pipeline: 'Oportunidade',
  prestador: 'Prestador',
  projeto_documento: 'Projeto',
  proxima_acao: 'Próxima ação',
  rdo: 'RDO',
  relatorio_fotografico: 'Relatório fotográfico',
  relatorio_mensal: 'Relatório mensal',
  user: 'Usuário',
};

/** Rótulos das chaves conhecidas de `detalhes`; a chave desconhecida aparece como veio. */
export const DETALHE_CHAVE_LABEL: Readonly<Record<string, string>> = {
  anexoId: 'Anexo',
  campos: 'Campos alterados',
  contratoId: 'Contrato',
  destinatarios: 'Destinatários',
  etapaId: 'Etapa',
  fotoId: 'Foto',
  lote: 'Lote',
  modulos: 'Módulos',
  numero: 'Número',
  obraId: 'Obra',
  primeiraGravacao: 'Primeira gravação',
  quantidade: 'Quantidade',
  quantidadeAnexos: 'Quantidade de anexos',
  quantidadeFotos: 'Quantidade de fotos',
  referenteMedicaoId: 'Medição referente',
  role: 'Perfil',
  statusAnterior: 'Status anterior',
  statusNovo: 'Status novo',
  tipo: 'Tipo',
  valor: 'Valor',
  valorContratado: 'Valor contratado',
};

/** Chaves cujo número é dinheiro (auditoria financeira; só o Master lê). */
export const DETALHE_CHAVES_MONETARIAS: readonly string[] = ['valor', 'valorContratado'];

/** Valores de texto conhecidos (status, perfil, tipo de movimentação); o resto aparece como veio. */
export const DETALHE_VALOR_LABEL: Readonly<Record<string, string>> = {
  Admin: 'Administrador',
  approved: 'Aprovada',
  Client: 'Cliente',
  entrada: 'Entrada',
  invoice_issued: 'NF emitida',
  liberado: 'Liberado',
  Master: 'Master',
  oculto: 'Oculto',
  pending_approval: 'Aguardando aprovação',
  saida: 'Saída',
};

/** Texto de uma ação; nunca herda do protótipo (`constructor`, `toString`) e cai no código cru. */
export const rotuloAcao = (codigo: string): string =>
  Object.hasOwn(ACAO_LABEL, codigo) ? ACAO_LABEL[codigo]! : codigo;

/** Texto de uma entidade, com o mesmo fallback. */
export const rotuloEntidade = (codigo: string): string =>
  Object.hasOwn(ENTIDADE_LABEL, codigo) ? ENTIDADE_LABEL[codigo]! : codigo;
