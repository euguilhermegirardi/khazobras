-- 011_proximas_acoes.sql
-- Proximas acoes da obra (SPEC secao 6 item 3): lista de acoes com responsavel, prazo e status.
-- Uso interno (Admin/Master); nenhuma rota de cliente. Responsavel e TEXTO LIVRE (prestador, fornecedor, equipe...), sem FK.
-- "Atrasada" NAO e coluna: a API calcula (prazo < hoje em Sao Paulo e status diferente de concluida).
-- Idempotente (IF NOT EXISTS); sem seed.
-- Aplicar: psql -d khazobras_db -f database/schema/011_proximas_acoes.sql

CREATE TABLE IF NOT EXISTS proximas_acoes (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    obra_id      UUID NOT NULL REFERENCES obras(id) ON DELETE CASCADE,
    descricao    TEXT NOT NULL,
    responsavel  TEXT,
    prazo        DATE,
    status       TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'em_andamento', 'concluida')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proximas_acoes_obra_status_prazo ON proximas_acoes(obra_id, status, prazo);
