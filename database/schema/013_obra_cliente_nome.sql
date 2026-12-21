-- 013_obra_cliente_nome.sql
-- Nome do cliente/contratante da obra (ex.: "Construtora X Ltda", "Joao e Maria Silva"): TEXTO LIVRE, so informativo.
-- NAO e vinculo de acesso: quem enxerga a obra continua sendo definido por user_obra (Master, em Gestao de usuarios).
-- Nullable, sem backfill (obras existentes ficam com NULL) e sem indice. O CHECK impede texto so de espacos (a API ja
-- normaliza vazio/espacos para NULL). Idempotente: se a coluna ja existe, o comando inteiro (inclusive o CHECK) e ignorado.
-- Aplicar: psql -d khazobras_db -f database/schema/013_obra_cliente_nome.sql

ALTER TABLE obras
    ADD COLUMN IF NOT EXISTS cliente_nome VARCHAR(150) NULL
        CONSTRAINT ck_obras_cliente_nome_nao_vazio CHECK (cliente_nome IS NULL OR char_length(btrim(cliente_nome)) > 0);
