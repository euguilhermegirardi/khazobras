-- 009_empresa_equipe.sql
-- Administracao (SPEC secao 6 item 21): dados da empresa (uma unica linha) e equipe fixa.
-- Uso interno (Admin/Master). valor_diaria e CUSTO INTERNO: nunca vai ao cliente.
-- Aplicar: psql -d khazobras_db -f database/schema/009_empresa_equipe.sql

-- ===== EMPRESA (linha unica) =====

CREATE TABLE empresa (
    id                      SMALLINT PRIMARY KEY DEFAULT 1,
    nome                    VARCHAR(150) NOT NULL,
    cnpj_cpf                VARCHAR(20),
    engenheiro_responsavel  VARCHAR(150),
    crea                    VARCHAR(30),
    telefone                VARCHAR(30),
    email                   VARCHAR(255),
    endereco                VARCHAR(300),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by              UUID NOT NULL REFERENCES users(id),
    CONSTRAINT empresa_linha_unica CHECK (id = 1)
);

-- ===== EQUIPE (colaboradores fixos) =====

CREATE TYPE equipe_membro_status AS ENUM ('ativo', 'inativo');

CREATE TABLE equipe_membros (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nome          VARCHAR(150) NOT NULL,
    funcao        VARCHAR(100),
    contato       VARCHAR(150),
    valor_diaria  NUMERIC(12,2),
    status        equipe_membro_status NOT NULL DEFAULT 'ativo',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT equipe_membros_valor_diaria_nao_negativo CHECK (valor_diaria IS NULL OR valor_diaria >= 0)
);

CREATE INDEX idx_equipe_membros_nome ON equipe_membros(nome);
