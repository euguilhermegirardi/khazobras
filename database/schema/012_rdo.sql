-- 012_rdo.sql
-- RDO, o diario de obra (SPEC secao 6 item 6): um registro por obra e por dia, feito pelo engenheiro (Admin/Master).
-- Uso interno: nenhuma rota de cliente le o RDO. Equipe = lista JSON de { funcao, quantidade } (0 a 30 itens, validada na API).
-- Clima, condicao de trabalho: TEXT com CHECK (nao sao enums do Postgres, como em 011): sem cast no Dapper; equipe usa ::jsonb.
-- Um RDO por (obra, data): UNIQUE (obra_id, data). Idempotente (IF NOT EXISTS); sem seed.
-- Aplicar: psql -d khazobras_db -f database/schema/012_rdo.sql

CREATE TABLE IF NOT EXISTS rdo (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    obra_id             UUID NOT NULL REFERENCES obras(id),
    data                DATE NOT NULL,
    clima_manha         TEXT NOT NULL CHECK (clima_manha IN ('sol', 'nublado', 'chuva', 'chuva_forte')),
    clima_tarde         TEXT NOT NULL CHECK (clima_tarde IN ('sol', 'nublado', 'chuva', 'chuva_forte')),
    condicao_trabalho   TEXT NOT NULL CHECK (condicao_trabalho IN ('normal', 'parcial', 'paralisado')),
    equipe              JSONB NOT NULL DEFAULT '[]'::jsonb,
    servicos_executados TEXT NOT NULL,
    ocorrencias         TEXT,
    observacoes         TEXT,
    created_by_user_id  UUID REFERENCES users(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_rdo_obra_data UNIQUE (obra_id, data)
);

CREATE INDEX IF NOT EXISTS idx_rdo_obra_data ON rdo(obra_id, data DESC);
