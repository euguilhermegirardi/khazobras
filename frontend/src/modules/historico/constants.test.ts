/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ACAO_LABEL,
  ANO_MAXIMO,
  ANO_MINIMO,
  BUSCA_DEBOUNCE_MS,
  DETALHES_ITENS_MAX,
  DETALHES_PROFUNDIDADE_MAX,
  ENTIDADE_LABEL,
  HISTORICO_BUSCA_MAX,
  HISTORICO_PAGE_SIZE,
  rotuloAcao,
  rotuloEntidade,
} from './constants';

/**
 * Ações que o backend grava (grep dos `RegistrarAsync` em backend/src/KhazObras.Application/Services, 17/12/2026, mais as
 * da medição, que passam por variável). Lista própria do teste, de propósito: se o backend ganhar uma ação, o teste
 * de varredura abaixo acusa e a lista é atualizada junto com o dicionário.
 */
const ACOES_DO_BACKEND = [
  'contrato_criado',
  'empresa_atualizada',
  'equipe_atualizada',
  'equipe_criada',
  'equipe_removida',
  'estoque_item_atualizado',
  'estoque_item_criado',
  'estoque_item_removido',
  'estoque_movimentacao_registrada',
  'etapa_atualizada',
  'etapa_criada',
  'fornecedor_ativado',
  'fornecedor_atualizado',
  'fornecedor_criado',
  'fornecedor_desativado',
  'fornecedor_removido',
  'foto_editada',
  'foto_removida',
  'fotos_reordenadas',
  'lancamento_anexo_removido',
  'lancamento_criado',
  'lancamento_editado',
  'lancamento_excluido',
  'lancamento_visibilidade_alterada',
  'medicao_aprovada',
  'medicao_criada',
  'medicao_nf_emitida',
  'notificacao_enviada',
  'obra_atualizada',
  'obra_criada',
  'pagamento_registrado',
  'pipeline_atualizado',
  'pipeline_criado',
  'pipeline_removido',
  'prestador_atualizado',
  'prestador_criado',
  'prestador_removido',
  'proxima_acao_atualizada',
  'proxima_acao_criada',
  'proxima_acao_removida',
  'projeto_editado',
  'projeto_enviado',
  'projeto_excluido',
  'rdo_atualizado',
  'rdo_criado',
  'rdo_removido',
  'relatorio_consolidado_gerado',
  'relatorio_fotografico_criado',
  'relatorio_fotografico_editado',
  'relatorio_fotografico_excluido',
  'relatorio_mensal_criado',
  'relatorio_mensal_editado',
  'relatorio_mensal_excluido',
  'relatorio_mensal_publicado',
  'senha_alteracao_falhou',
  'senha_alterada',
  'usuario_criado',
  'usuario_desativado',
  'usuario_desvinculado_obra',
  'usuario_reativado',
  'usuario_vinculado_obra',
];

/** Entidades gravadas (constantes `EntidadeAuditoria` etc. dos serviços). */
const ENTIDADES_DO_BACKEND = [
  'contrato',
  'empresa',
  'equipe_membro',
  'estoque_item',
  'estoque_movimentacao',
  'etapa',
  'financeiro_lancamento',
  'fornecedor',
  'medicao',
  'obra',
  'pagamento',
  'pipeline',
  'prestador',
  'projeto_documento',
  'proxima_acao',
  'rdo',
  'relatorio_fotografico',
  'relatorio_mensal',
  'user',
];

// Código-fonte dos serviços do backend. O vitest roda com `frontend/` como diretório atual (no jsdom o
// `import.meta.url` não é de arquivo) e o Vite nega `?raw` fora da raiz, então a leitura é direta pelo Node.
const PASTA_SERVICES = resolve(process.cwd(), '../backend/src/KhazObras.Application/Services');

const lerServices = (): string[] =>
  readdirSync(PASTA_SERVICES)
    .filter((nome) => nome.endsWith('.cs'))
    .map((nome) => readFileSync(join(PASTA_SERVICES, nome), 'utf8'));

describe('historico/constants - dicionário de ações e entidades', () => {
  it.each(ACOES_DO_BACKEND)('a ação "%s" tem texto em português diferente do código', (codigo) => {
    expect(Object.hasOwn(ACAO_LABEL, codigo)).toBe(true);
    expect(rotuloAcao(codigo)).not.toBe(codigo);
    expect(rotuloAcao(codigo)).not.toMatch(/_/);
  });

  it.each(ENTIDADES_DO_BACKEND)('a entidade "%s" tem texto em português diferente do código', (codigo) => {
    expect(Object.hasOwn(ENTIDADE_LABEL, codigo)).toBe(true);
    expect(rotuloEntidade(codigo)).not.toBe(codigo);
    expect(rotuloEntidade(codigo)).not.toMatch(/_/);
  });

  it('as ações citadas na especificação (obra, etapa, lançamento, fotográfico, senha) têm o texto esperado', () => {
    expect(rotuloAcao('obra_criada')).toBe('Obra criada');
    expect(rotuloAcao('etapa_criada')).toBe('Etapa criada');
    expect(rotuloAcao('etapa_atualizada')).toBe('Etapa atualizada');
    expect(rotuloAcao('lancamento_criado')).toBe('Lançamento criado');
    expect(rotuloAcao('relatorio_fotografico_criado')).toBe('Relatório fotográfico criado');
    expect(rotuloAcao('senha_alterada')).toBe('Senha alterada');
    expect(rotuloAcao('senha_alteracao_falhou')).toBe('Tentativa de troca de senha recusada');
  });

  it('o dicionário não tem rótulos repetidos (duas ações distintas não podem parecer a mesma)', () => {
    const acoes = Object.values(ACAO_LABEL);
    expect(new Set(acoes).size).toBe(acoes.length);
    const entidades = Object.values(ENTIDADE_LABEL);
    expect(new Set(entidades).size).toBe(entidades.length);
  });

  it('varredura do backend: todo literal de ação/entidade gravado em Application/Services tem rótulo', () => {
    const fontes = lerServices();
    expect(fontes.length).toBeGreaterThan(10);
    const achados = new Set<string>();
    for (const fonte of fontes) {
      // Literais dentro de cada chamada a RegistrarAsync(...), até o ");" que a fecha.
      for (const trecho of fonte.matchAll(/RegistrarAsync\(([\s\S]*?)\);/g)) {
        for (const literal of (trecho[1] ?? '').matchAll(/"([a-z]+(?:_[a-z]+)*)"/g)) achados.add(literal[1]!);
      }
      // Constantes de entidade e de ação.
      for (const constante of fonte.matchAll(/const string (?:Entidade|Acao)\w*\s*=\s*"([a-z_]+)"/g)) {
        achados.add(constante[1]!);
      }
    }
    expect(achados.size).toBeGreaterThan(40);
    const semRotulo = [...achados].filter((c) => !Object.hasOwn(ACAO_LABEL, c) && !Object.hasOwn(ENTIDADE_LABEL, c));
    expect(semRotulo).toEqual([]);
  });

  it('o dicionário não tem lixo: toda ação e entidade com rótulo existe no backend', () => {
    expect(Object.keys(ACAO_LABEL).filter((c) => !ACOES_DO_BACKEND.includes(c))).toEqual([]);
    expect(Object.keys(ENTIDADE_LABEL).filter((c) => !ENTIDADES_DO_BACKEND.includes(c))).toEqual([]);
  });
});

describe('historico/constants - fallback para código desconhecido', () => {
  it.each(['backup_executado', '', 'OBRA_CRIADA', ' obra_criada'])('devolve "%s" como veio', (codigo) => {
    expect(rotuloAcao(codigo)).toBe(codigo);
    expect(rotuloEntidade(codigo)).toBe(codigo);
  });

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf'])(
    'não herda do protótipo: "%s" volta cru',
    (codigo) => {
      expect(rotuloAcao(codigo)).toBe(codigo);
      expect(rotuloEntidade(codigo)).toBe(codigo);
      expect(typeof rotuloAcao(codigo)).toBe('string');
    },
  );
});

describe('historico/constants - limites iguais aos do backend (API.md)', () => {
  it('página de 20, busca de 150, debounce de 300 ms e anos de 2000 a 2100', () => {
    expect(HISTORICO_PAGE_SIZE).toBe(20);
    expect(HISTORICO_BUSCA_MAX).toBe(150);
    expect(BUSCA_DEBOUNCE_MS).toBe(300);
    expect(ANO_MINIMO).toBe(2000);
    expect(ANO_MAXIMO).toBe(2100);
  });

  it('detalhes: 6 níveis e 100 itens', () => {
    expect(DETALHES_PROFUNDIDADE_MAX).toBe(6);
    expect(DETALHES_ITENS_MAX).toBe(100);
  });
});
